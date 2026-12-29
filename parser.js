/**
 * parser.js
 * Engine parsing JSON Power Automate (Clipboard JSON & Full Flow Definition JSON)
 * menjadi AST terurut berdasarkan graf dependensi runAfter + sanitizer lintas format.
 */

;(function (global) {
  'use strict'

  const CONNECTOR_LABELS = {
    shared_sharepointonline: 'SharePoint',
    shared_excelonlinebusiness: 'Excel Online',
    shared_teams: 'Microsoft Teams',
    shared_office365: 'Outlook 365',
    shared_onedriveforbusiness: 'OneDrive',
    shared_approvals: 'Approvals',
    shared_sql: 'SQL Server',
    shared_commondataserviceforapps: 'Dataverse',
    shared_planner: 'Planner',
    shared_powerappsnotification: 'Power Apps'
  }

  const TRIGGER_KIND_LABELS = {
    PowerAppV2: 'Power Apps V2',
    PowerApp: 'Power Apps',
    Button: 'Manual Button',
    Http: 'HTTP Request',
    Geofence: 'Geofence',
    Skills: 'Skills'
  }

  const TYPE_LABELS = {
    Flow: { label: 'Flow Definition', category: 'flow', isContainer: true },
    Scope: { label: 'Scope', category: 'scope', isContainer: true },
    Foreach: { label: 'Apply to each', category: 'loop', isContainer: true },
    Until: { label: 'Do until', category: 'loop', isContainer: true },
    If: { label: 'Condition (If)', category: 'if', isContainer: true },
    Switch: { label: 'Switch', category: 'if', isContainer: true },
    Compose: { label: 'Compose', category: 'default', isContainer: false },
    Query: { label: 'Filter array', category: 'default', isContainer: false },
    Select: { label: 'Select', category: 'default', isContainer: false },
    Table: { label: 'Select', category: 'default', isContainer: false },
    Join: { label: 'Join', category: 'default', isContainer: false },
    ParseJson: { label: 'Parse JSON', category: 'default', isContainer: false },
    InitializeVariable: {
      label: 'Initialize variable',
      category: 'var',
      isContainer: false
    },
    SetVariable: { label: 'Set variable', category: 'var', isContainer: false },
    IncrementVariable: {
      label: 'Increment variable',
      category: 'var',
      isContainer: false
    },
    DecrementVariable: {
      label: 'Decrement variable',
      category: 'var',
      isContainer: false
    },
    AppendToArrayVariable: {
      label: 'Append to array',
      category: 'var',
      isContainer: false
    },
    AppendToStringVariable: {
      label: 'Append to string',
      category: 'var',
      isContainer: false
    },
    Http: { label: 'HTTP Request', category: 'conn', isContainer: false },
    Workflow: {
      label: 'Run a Child Flow',
      category: 'conn',
      isContainer: false
    },
    Response: { label: 'Response', category: 'conn', isContainer: false },
    Terminate: { label: 'Terminate', category: 'fail', isContainer: false },
    Request: {
      label: 'Request Trigger',
      category: 'trigger',
      isContainer: false
    },
    Recurrence: {
      label: 'Recurrence Trigger',
      category: 'trigger',
      isContainer: false
    },
    OpenApiConnectionNotification: {
      label: 'Notification Trigger',
      category: 'trigger',
      isContainer: false
    }
  }

  function formatActionName(rawName) {
    if (!rawName) return 'Unnamed Action'
    return String(rawName)
      .replace(/_:_/g, ' : ')
      .replace(/_-_/g, ' - ')
      .replace(/_/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  }

  function resolveConnectorLabel(host) {
    const connRaw =
      (host && host.connectionName) ||
      (host && host.apiId ? String(host.apiId).split('/').pop() : '') ||
      ''
    return (
      CONNECTOR_LABELS[connRaw] ||
      connRaw
        .replace(/^shared_/, '')
        .replace(/online$/, '')
        .toUpperCase() ||
      'Connector'
    )
  }

  function resolveActionType(def, isTrigger = false) {
    const rawType = (def && def.type) || 'Unknown'

    if (isTrigger) {
      if (rawType === 'Request') {
        const kindLabel = TRIGGER_KIND_LABELS[def.kind] || def.kind || 'Request'
        return {
          rawType,
          displayType: `Trigger · ${kindLabel}`,
          category: 'trigger',
          isContainer: false
        }
      }
      if (
        rawType === 'OpenApiConnection' ||
        rawType === 'OpenApiConnectionWebhook' ||
        rawType === 'OpenApiConnectionNotification' ||
        rawType === 'ApiConnection'
      ) {
        const host = def.inputs && def.inputs.host ? def.inputs.host : {}
        const opId = host.operationId || 'Trigger'
        return {
          rawType,
          displayType: `Trigger · ${resolveConnectorLabel(host)} · ${opId}`,
          category: 'trigger',
          isContainer: false
        }
      }
      if (rawType === 'Recurrence') {
        return {
          rawType,
          displayType: 'Trigger · Recurrence',
          category: 'trigger',
          isContainer: false
        }
      }
      return {
        rawType,
        displayType: `Trigger · ${def.kind || rawType}`,
        category: 'trigger',
        isContainer: false
      }
    }

    if (rawType === 'Response' && def.kind === 'PowerApp') {
      return {
        rawType,
        displayType: 'Response · Power Apps',
        category: 'conn',
        isContainer: false
      }
    }

    if (
      rawType === 'OpenApiConnection' ||
      rawType === 'OpenApiConnectionWebhook' ||
      rawType === 'ApiConnection'
    ) {
      const host = def.inputs && def.inputs.host ? def.inputs.host : {}
      const opId = host.operationId || 'Operation'
      return {
        rawType,
        displayType: `${resolveConnectorLabel(host)} · ${opId}`,
        category: 'conn',
        isContainer: false
      }
    }

    if (TYPE_LABELS[rawType]) {
      return {
        rawType,
        displayType: TYPE_LABELS[rawType].label,
        category: TYPE_LABELS[rawType].category,
        isContainer: TYPE_LABELS[rawType].isContainer
      }
    }

    return {
      rawType,
      displayType: rawType,
      category: 'default',
      isContainer: Boolean(def && (def.actions || def.else || def.cases))
    }
  }

  function scheduleExecutionStages(actionsMap) {
    if (!actionsMap || typeof actionsMap !== 'object') {
      return { stages: [], externalDeps: [] }
    }

    const keys = Object.keys(actionsMap)
    if (keys.length === 0) {
      return { stages: [], externalDeps: [] }
    }

    const keySet = new Set(keys)
    const inDegree = new Map()
    const dependents = new Map()
    const externalDeps = []

    keys.forEach((k) => {
      inDegree.set(k, 0)
      dependents.set(k, [])
    })

    keys.forEach((k) => {
      const def = actionsMap[k] || {}
      const runAfter =
        def.runAfter && typeof def.runAfter === 'object' ? def.runAfter : {}
      Object.keys(runAfter).forEach((p) => {
        if (keySet.has(p)) {
          inDegree.set(k, inDegree.get(k) + 1)
          dependents.get(p).push(k)
        } else {
          externalDeps.push({
            target: k,
            source: p,
            statuses: runAfter[p] || []
          })
        }
      })
    })

    const stages = []
    const visited = new Set()
    let ready = keys.filter((k) => inDegree.get(k) === 0)

    while (ready.length > 0) {
      stages.push([...ready])
      ready.forEach((k) => visited.add(k))

      const nextReady = []
      ready.forEach((k) => {
        dependents.get(k).forEach((child) => {
          inDegree.set(child, inDegree.get(child) - 1)
          if (inDegree.get(child) === 0 && !visited.has(child)) {
            nextReady.push(child)
          }
        })
      })
      ready = nextReady
    }

    const remaining = keys.filter((k) => !visited.has(k))
    if (remaining.length > 0) {
      stages.push(remaining)
    }

    return { stages, externalDeps }
  }

  function buildNode(rawName, def, depth, pathId, options = {}) {
    const isTrigger = Boolean(options.isTrigger)
    const typeInfo = resolveActionType(def, isTrigger)
    const runAfter =
      def && def.runAfter && typeof def.runAfter === 'object'
        ? def.runAfter
        : {}
    const runAfterEntries = Object.entries(runAfter).map(
      ([parent, statuses]) => ({
        parent,
        parentClean: formatActionName(parent),
        statuses: Array.isArray(statuses) ? statuses : []
      })
    )

    const failureStatuses = new Set(['Failed', 'TimedOut', 'Aborted'])
    const hasFailureTrigger = runAfterEntries.some((entry) =>
      entry.statuses.some((s) => failureStatuses.has(s))
    )

    const triggerParams =
      isTrigger &&
      def &&
      def.inputs &&
      def.inputs.schema &&
      def.inputs.schema.properties
        ? Object.keys(def.inputs.schema.properties)
        : []

    const node = {
      id: pathId,
      rawName,
      cleanName: formatActionName(rawName),
      rawType: typeInfo.rawType,
      displayType: typeInfo.displayType,
      category: hasFailureTrigger ? 'fail' : typeInfo.category,
      isContainer: typeInfo.isContainer,
      isTrigger,
      depth,
      runAfter: runAfterEntries,
      hasFailureTrigger,
      foreachExpr: def && def.foreach ? def.foreach : null,
      switchExpr:
        def && def.type === 'Switch' && def.expression
          ? String(def.expression)
          : null,
      triggerParams,
      branches: []
    }

    if (!def || typeof def !== 'object' || isTrigger) return node

    if (
      def.type === 'Scope' ||
      def.type === 'Foreach' ||
      def.type === 'Until'
    ) {
      const childStages = buildStagesTree(def.actions || {}, depth + 1, pathId)
      node.branches.push({
        key: 'body',
        label: def.type === 'Foreach' ? 'Loop Body' : 'Actions',
        tagClass: '',
        stages: childStages,
        isEmpty: childStages.length === 0
      })
    } else if (def.type === 'If') {
      const yesStages = buildStagesTree(
        def.actions || {},
        depth + 1,
        `${pathId}.yes`
      )
      node.branches.push({
        key: 'yes',
        label: 'If Yes (True)',
        tagClass: 'branch-tag-yes',
        stages: yesStages,
        isEmpty: yesStages.length === 0
      })

      const elseActions = (def.else && def.else.actions) || {}
      const noStages = buildStagesTree(elseActions, depth + 1, `${pathId}.no`)
      node.branches.push({
        key: 'no',
        label: 'If No (False)',
        tagClass: 'branch-tag-no',
        stages: noStages,
        isEmpty: noStages.length === 0
      })
    } else if (def.type === 'Switch') {
      const cases = def.cases && typeof def.cases === 'object' ? def.cases : {}
      Object.entries(cases).forEach(([caseKey, caseObj], idx) => {
        const caseLabel =
          caseObj && caseObj.case !== undefined
            ? `Case: ${caseObj.case}`
            : caseKey
        const cStages = buildStagesTree(
          (caseObj && caseObj.actions) || {},
          depth + 1,
          `${pathId}.case${idx}`
        )
        node.branches.push({
          key: `case_${idx}`,
          label: caseLabel,
          tagClass: 'branch-tag-case',
          stages: cStages,
          isEmpty: cStages.length === 0
        })
      })

      const defaultActions = (def.default && def.default.actions) || {}
      const defStages = buildStagesTree(
        defaultActions,
        depth + 1,
        `${pathId}.default`
      )
      node.branches.push({
        key: 'default',
        label: 'Default',
        tagClass: 'branch-tag-no',
        stages: defStages,
        isEmpty: defStages.length === 0
      })
    } else if (def.actions && typeof def.actions === 'object') {
      const childStages = buildStagesTree(def.actions, depth + 1, pathId)
      node.branches.push({
        key: 'body',
        label: 'Actions',
        tagClass: '',
        stages: childStages,
        isEmpty: childStages.length === 0
      })
    }

    return node
  }

  function buildStagesTree(actionsMap, depth, parentPath) {
    const { stages } = scheduleExecutionStages(actionsMap)
    return stages.map((stageKeys, sIdx) =>
      stageKeys.map((key, nIdx) =>
        buildNode(
          key,
          actionsMap[key],
          depth,
          `${parentPath}.s${sIdx}_n${nIdx}`
        )
      )
    )
  }

  function buildFlowRootNode(flowMeta, definitionObj) {
    const triggersMap =
      definitionObj &&
      definitionObj.triggers &&
      typeof definitionObj.triggers === 'object'
        ? definitionObj.triggers
        : {}
    const actionsMap =
      definitionObj &&
      definitionObj.actions &&
      typeof definitionObj.actions === 'object'
        ? definitionObj.actions
        : {}

    const triggerKeys = Object.keys(triggersMap)
    const triggerStage = triggerKeys.map((tKey, idx) =>
      buildNode(tKey, triggersMap[tKey], 1, `root.t_${idx}`, {
        isTrigger: true
      })
    )

    const actionStages = buildStagesTree(actionsMap, 1, 'root')
    const combinedStages =
      triggerStage.length > 0 ? [triggerStage, ...actionStages] : actionStages

    const rawName = flowMeta.name || flowMeta.displayName || 'Flow_Root'
    const cleanName = flowMeta.displayName || formatActionName(rawName)
    const stateLabel = flowMeta.state
      ? `Flow · ${flowMeta.state}`
      : 'Flow Definition'

    return {
      id: 'root',
      rawName,
      cleanName,
      rawType: 'Flow',
      displayType: stateLabel,
      category: 'flow',
      isContainer: true,
      isTrigger: false,
      depth: 0,
      runAfter: [],
      hasFailureTrigger: false,
      foreachExpr: null,
      switchExpr: null,
      triggerParams: [],
      flowMeta: {
        state: flowMeta.state || '-',
        schema: definitionObj.$schema || '-',
        contentVersion: definitionObj.contentVersion || '-',
        connections: flowMeta.connectionKeys || [],
        parameters: Object.keys(definitionObj.parameters || {})
      },
      branches: [
        {
          key: 'body',
          label: 'Flow Execution',
          tagClass: '',
          stages: combinedStages,
          isEmpty: combinedStages.length === 0
        }
      ]
    }
  }

  function computeStats(rootNode) {
    let totalActions = 0
    let triggers = 0
    let containers = 0
    let conditions = 0
    let maxDepth = 0

    function walk(node) {
      if (node.rawType !== 'Flow') {
        if (node.isTrigger) {
          triggers++
        } else {
          totalActions++
          if (node.isContainer) containers++
          if (node.rawType === 'If' || node.rawType === 'Switch') conditions++
        }
      }
      if (node.depth > maxDepth) maxDepth = node.depth
      node.branches.forEach((b) => {
        b.stages.forEach((stage) => stage.forEach(walk))
      })
    }

    walk(rootNode)
    return { totalActions, triggers, containers, conditions, maxDepth }
  }

  function isWorkflowDefObject(obj) {
    return (
      obj &&
      typeof obj === 'object' &&
      ((obj.actions && typeof obj.actions === 'object') ||
        (obj.triggers && typeof obj.triggers === 'object'))
    )
  }

  function parsePowerAutomateJson(rawJsonText) {
    if (!rawJsonText || typeof rawJsonText !== 'string') {
      throw new Error('Teks JSON kosong.')
    }

    let parsed
    try {
      parsed = JSON.parse(rawJsonText.trim())
    } catch (err) {
      throw new Error('Format bukan JSON yang valid: ' + err.message)
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(
        'Payload JSON harus berupa objek Power Automate yang valid.'
      )
    }

    let rootNode
    let format

    // 1. Clipboard JSON ("Copy to my clipboard (preview)")
    if (
      parsed.operationDefinition &&
      typeof parsed.operationDefinition === 'object'
    ) {
      const opName =
        parsed.operationName || parsed.operationDefinition.type || 'Root_Action'
      rootNode = buildNode(opName, parsed.operationDefinition, 0, 'root', {
        isTrigger: Boolean(parsed.isTrigger)
      })
      format = { id: 'clipboard', label: 'Clipboard JSON' }
    }
    // 2. Wrapped Full Flow Definition (properties.definition.{triggers, actions})
    else if (
      parsed.properties &&
      isWorkflowDefObject(parsed.properties.definition)
    ) {
      const props = parsed.properties
      rootNode = buildFlowRootNode(
        {
          name: parsed.name || props.displayName || 'Power_Automate_Flow',
          displayName: props.displayName || parsed.name || '',
          state: props.state || '',
          connectionKeys: Object.keys(
            props.connectionReferences || parsed.connectionReferences || {}
          )
        },
        props.definition
      )
      format = { id: 'wrapped-definition', label: 'Full Definition' }
    }
    // 3. Unwrapped Definition Wrapper ({ definition: { triggers, actions } })
    else if (isWorkflowDefObject(parsed.definition)) {
      rootNode = buildFlowRootNode(
        {
          name: parsed.name || parsed.displayName || 'Power_Automate_Flow',
          displayName: parsed.displayName || parsed.name || '',
          state: parsed.state || '',
          connectionKeys: Object.keys(parsed.connectionReferences || {})
        },
        parsed.definition
      )
      format = { id: 'definition-wrapper', label: 'Flow Definition' }
    }
    // 4. Raw Logic Apps / Workflow Definition ({ $schema, triggers, actions })
    else if (isWorkflowDefObject(parsed)) {
      rootNode = buildFlowRootNode(
        {
          name: parsed.operationName || parsed.name || 'Workflow_Definition',
          displayName:
            parsed.displayName || parsed.operationName || parsed.name || '',
          state: '',
          connectionKeys: Object.keys(parsed.connectionReferences || {})
        },
        parsed
      )
      format = { id: 'raw-workflow-definition', label: 'Workflow Definition' }
    }
    // 5. Single action definition ({ type: "...", inputs: ... })
    else if (parsed.type) {
      rootNode = buildNode(
        parsed.operationName || parsed.type,
        parsed,
        0,
        'root'
      )
      format = { id: 'single-action', label: 'Single Action' }
    } else {
      throw new Error(
        "JSON tidak dikenali (tidak ditemukan 'operationDefinition', 'properties.definition', 'triggers/actions', atau 'type')."
      )
    }

    return {
      raw: parsed,
      root: rootNode,
      stats: computeStats(rootNode),
      format
    }
  }

  function sanitizeConnectionRefs(refs) {
    if (!refs || typeof refs !== 'object') return {}
    const out = {}
    Object.entries(refs).forEach(([k, v]) => {
      const item = v && typeof v === 'object' ? { ...v } : {}
      if (item.connection && typeof item.connection === 'object') {
        item.connection = {
          ...item.connection,
          id: item.connection.id
            ? `/providers/Microsoft.PowerApps/apis/${k}/connections/[REDACTED]`
            : '[REDACTED]'
        }
      }
      if (item.connectionName !== undefined) item.connectionName = '[REDACTED]'
      if (item.id !== undefined) item.id = '[REDACTED]'
      out[k] = item
    })
    return out
  }

  function sanitizePowerAutomateJson(rawData) {
    const clone = JSON.parse(JSON.stringify(rawData))

    function cleanDef(def) {
      if (!def || typeof def !== 'object') return def
      const out = { type: def.type }
      if (def.kind) out.kind = def.kind
      if (def.runAfter) out.runAfter = def.runAfter

      if (def.inputs && typeof def.inputs === 'object') {
        out.inputs = {}
        if (def.inputs.host && typeof def.inputs.host === 'object') {
          const hostOut = {
            connectionName: def.inputs.host.connectionName || 'connector',
            operationId: def.inputs.host.operationId || 'Operation'
          }
          if (def.inputs.host.apiId) {
            const match = String(def.inputs.host.apiId).match(/\/apis\/[^/]+$/)
            hostOut.apiId = match
              ? `/providers/Microsoft.PowerApps${match[0]}`
              : '[REDACTED]'
          }
          out.inputs.host = hostOut
        }
        if (def.inputs.schema && typeof def.inputs.schema === 'object') {
          const schemaClone = JSON.parse(JSON.stringify(def.inputs.schema))
          if (
            schemaClone.properties &&
            typeof schemaClone.properties === 'object'
          ) {
            Object.values(schemaClone.properties).forEach((prop) => {
              if (
                prop &&
                typeof prop === 'object' &&
                prop.description !== undefined
              ) {
                prop.description = '[REDACTED]'
              }
            })
          }
          out.inputs.schema = schemaClone
        }
        if (def.inputs.statusCode !== undefined)
          out.inputs.statusCode = def.inputs.statusCode
        if (def.inputs.parameters !== undefined) out.inputs.parameters = {}
        if (def.inputs.value !== undefined) out.inputs.value = '[REDACTED]'
        if (def.inputs.uri !== undefined) out.inputs.uri = '[REDACTED]'
        if (def.inputs.body !== undefined) out.inputs.body = '[REDACTED]'
        if (def.inputs.headers !== undefined) out.inputs.headers = '[REDACTED]'
        if (def.inputs.queries !== undefined) out.inputs.queries = '[REDACTED]'
        if (def.inputs.authentication !== undefined)
          out.inputs.authentication = '[REDACTED]'
      }

      if (def.expression) out.expression = { _sanitized: true }
      if (def.foreach) out.foreach = def.foreach

      if (def.actions && typeof def.actions === 'object') {
        out.actions = {}
        Object.entries(def.actions).forEach(([k, v]) => {
          out.actions[k] = cleanDef(v)
        })
      }
      if (def.else && def.else.actions) {
        out.else = { actions: {} }
        Object.entries(def.else.actions).forEach(([k, v]) => {
          out.else.actions[k] = cleanDef(v)
        })
      }
      if (def.cases && typeof def.cases === 'object') {
        out.cases = {}
        Object.entries(def.cases).forEach(([k, cObj]) => {
          out.cases[k] = { case: cObj.case, actions: {} }
          if (cObj.actions) {
            Object.entries(cObj.actions).forEach(([ak, av]) => {
              out.cases[k].actions[ak] = cleanDef(av)
            })
          }
        })
      }
      if (def.default && def.default.actions) {
        out.default = { actions: {} }
        Object.entries(def.default.actions).forEach(([k, v]) => {
          out.default.actions[k] = cleanDef(v)
        })
      }

      return out
    }

    function cleanWorkflowDefinition(defObj) {
      const out = {}
      if (defObj.$schema) out.$schema = defObj.$schema
      if (defObj.contentVersion) out.contentVersion = defObj.contentVersion
      if (defObj.parameters && typeof defObj.parameters === 'object') {
        out.parameters = {}
        Object.keys(defObj.parameters).forEach((k) => {
          out.parameters[k] = { value: '[REDACTED]' }
        })
      }
      if (defObj.triggers && typeof defObj.triggers === 'object') {
        out.triggers = {}
        Object.entries(defObj.triggers).forEach(([k, v]) => {
          out.triggers[k] = cleanDef(v)
        })
      }
      if (defObj.actions && typeof defObj.actions === 'object') {
        out.actions = {}
        Object.entries(defObj.actions).forEach(([k, v]) => {
          out.actions[k] = cleanDef(v)
        })
      }
      if (defObj.outputs !== undefined) out.outputs = {}
      return out
    }

    if (clone.operationDefinition) {
      const res = {
        id: '{sanitized-id}',
        brandColor: clone.brandColor || '#0078D4',
        connectorDisplayName: clone.connectorDisplayName || '',
        isTrigger: Boolean(clone.isTrigger),
        operationName: clone.operationName || 'Scope',
        operationDefinition: cleanDef(clone.operationDefinition)
      }
      if (clone.connectionReferences) {
        res.connectionReferences = sanitizeConnectionRefs(
          clone.connectionReferences
        )
      }
      return res
    }

    if (clone.properties && isWorkflowDefObject(clone.properties.definition)) {
      return {
        name: clone.name || 'sanitized-flow',
        properties: {
          displayName:
            clone.properties.displayName || clone.name || 'Sanitized Flow',
          state: clone.properties.state || '',
          connectionReferences: sanitizeConnectionRefs(
            clone.properties.connectionReferences
          ),
          definition: cleanWorkflowDefinition(clone.properties.definition)
        }
      }
    }

    if (isWorkflowDefObject(clone.definition)) {
      return {
        name: clone.name || 'sanitized-flow',
        displayName: clone.displayName || clone.name || 'Sanitized Flow',
        connectionReferences: sanitizeConnectionRefs(
          clone.connectionReferences
        ),
        definition: cleanWorkflowDefinition(clone.definition)
      }
    }

    if (isWorkflowDefObject(clone)) {
      return cleanWorkflowDefinition(clone)
    }

    return cleanDef(clone)
  }

  global.PAFlowParser = {
    parsePowerAutomateJson,
    sanitizePowerAutomateJson,
    formatActionName
  }
})(window)
