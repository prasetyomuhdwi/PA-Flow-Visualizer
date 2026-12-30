/**
 * app.js
 * Controller utama untuk interaksi UI, global Ctrl+V paste, pemilih file JSON,
 * pencarian tree, zoom/pan diagram SVG offline, dan ekspor kode PlantUML / Sanitized JSON.
 */

;(function () {
  'use strict'

  const SAMPLE_JSON = {
    id: '{sample-guid}',
    brandColor: '#8C3900',
    connectorDisplayName: 'Control',
    isTrigger: false,
    operationName: 'Scope',
    operationDefinition: {
      type: 'Scope',
      actions: {
        'Get_items_:_tbSource': {
          type: 'OpenApiConnection',
          inputs: {
            host: {
              connectionName: 'shared_sharepointonline',
              operationId: 'GetItems'
            },
            parameters: {}
          },
          runAfter: {}
        },
        Apply_to_each: {
          type: 'Foreach',
          foreach: "@outputs('Get_items_:_tbSource')?['body/value']",
          actions: {
            'Increment_variable_:_varIndexLoop': {
              type: 'IncrementVariable',
              inputs: { name: 'varIndexLoop', value: 1 },
              runAfter: {}
            },
            ID: {
              type: 'Compose',
              inputs: "@items('Apply_to_each')?['ID']",
              runAfter: { 'Increment_variable_:_varIndexLoop': ['Succeeded'] }
            },
            Get_item_tbSource_by_ID: {
              type: 'OpenApiConnection',
              inputs: {
                host: {
                  connectionName: 'shared_sharepointonline',
                  operationId: 'HttpRequest'
                },
                parameters: {}
              },
              runAfter: { ID: ['Succeeded'] }
            },
            'Data_To_Check_:_Mandatory': {
              type: 'Compose',
              inputs: {},
              runAfter: { Get_item_tbSource_by_ID: ['Succeeded'] }
            },
            'Check_Data_:_Mandatory_not_empty': {
              type: 'Compose',
              inputs: '[REDACTED]',
              runAfter: { 'Data_To_Check_:_Mandatory': ['Succeeded'] }
            },
            'Check_Data_:_Mandatory_-_Log_Field_yang_Tidak_Valid': {
              type: 'Compose',
              inputs: '[REDACTED]',
              runAfter: { 'Check_Data_:_Mandatory_not_empty': ['Succeeded'] }
            },
            'Condition_:_Mandatory_not_empty': {
              type: 'If',
              actions: {},
              runAfter: {
                'Check_Data_:_Mandatory_-_Log_Field_yang_Tidak_Valid': [
                  'Succeeded'
                ]
              },
              else: {
                actions: {
                  'Append_to_array_:_varFailedMandatory': {
                    type: 'AppendToArrayVariable',
                    inputs: { name: 'varFailedMandatory' },
                    runAfter: {}
                  }
                }
              }
            },
            'Data_To_Check_:_Optional': {
              type: 'Compose',
              inputs: {},
              runAfter: { 'Condition_:_Mandatory_not_empty': ['Succeeded'] }
            },
            'Check_Data_:_Optional_not_empty': {
              type: 'Compose',
              inputs: '[REDACTED]',
              runAfter: { 'Data_To_Check_:_Optional': ['Succeeded'] }
            },
            'Check_Data_:_Optional_-_Log_Field_yang_Tidak_Valid': {
              type: 'Compose',
              inputs: '[REDACTED]',
              runAfter: { 'Check_Data_:_Optional_not_empty': ['Succeeded'] }
            },
            'Select_:_FailedMandatoryID': {
              type: 'Select',
              inputs: {},
              runAfter: {
                'Check_Data_:_Optional_-_Log_Field_yang_Tidak_Valid': [
                  'Succeeded'
                ]
              }
            },
            'Condition_:_Optional_not_empty': {
              type: 'If',
              actions: {
                'Append_to_array_:_varDataValid': {
                  type: 'AppendToArrayVariable',
                  inputs: { name: 'varDataValid' },
                  runAfter: {}
                }
              },
              runAfter: { 'Select_:_FailedMandatoryID': ['Succeeded'] },
              else: {
                actions: {
                  'Condition_:_FailedOptOnly': {
                    type: 'If',
                    actions: {
                      'Append_to_array_:_varFailedOptOnly': {
                        type: 'AppendToArrayVariable',
                        inputs: { name: 'varFailedOptOnly' },
                        runAfter: {}
                      }
                    },
                    runAfter: {}
                  }
                }
              }
            },
            'Condition_:_empty_full': {
              type: 'If',
              actions: {
                'Append_to_array_:_varFailedFully': {
                  type: 'AppendToArrayVariable',
                  inputs: { name: 'varFailedFully' },
                  runAfter: {}
                }
              },
              runAfter: { 'Condition_:_Optional_not_empty': ['Succeeded'] }
            }
          },
          runAfter: { 'Get_items_:_tbSource': ['Succeeded'] }
        }
      },
      runAfter: { 'Initialize_variable_:_varSuccess': ['Succeeded'] }
    }
  }

  const state = {
    parsedResult: null,
    sourceLabel: '',
    sourceBaseName: 'power-automate-flow',
    leftPaneMinimized: false,
    leftPaneMinimized: false,
    leftPaneWidth: 380,
    selectedNodeId: null,
    collapsedIds: new Set(),
    searchQuery: '',
    cleanNames: true,
    pumlShowTypes: true,
    pumlShowEmpty: true,
    pumlSkinparam: true,
    zoom: 1,
    theme: 'dark'
  }

  const el = {}

  function cacheElements() {
    ;[
      'activeFormatBadge',
      'btnMinimizeLeft',
      'paneSplitter',
      'btnRestoreLeft',
      'fileJsonInput',
      'dropOverlay',
      'activeSourceBadge',
      'btnPasteClipboard',
      'btnOpenFile',
      'btnToggleRawInput',
      'btnLoadSample',
      'btnCopySanitized',
      'btnThemeToggle',
      'rawInputDrawer',
      'rawJsonTextarea',
      'btnDrawerOpenFile',
      'btnParseManual',
      'btnCloseDrawer',
      'emptyState',
      'btnEmptyPaste',
      'btnEmptyOpenFile',
      'btnEmptySample',
      'splitContainer',
      'statsBadge',
      'chkCleanNames',
      'btnExpandAll',
      'btnCollapseAll',
      'treeSearchInput',
      'btnClearSearch',
      'treeContainer',
      'inspectorTypeTag',
      'inspectorBody',
      'visualToolbar',
      'plantUmlToolbar',
      'mermaidToolbar',
      'btnZoomOut',
      'zoomLevelLabel',
      'btnZoomIn',
      'btnZoomReset',
      'btnDownloadSvg',
      'svgViewport',
      'svgCanvasWrap',
      'optPumlShowTypes',
      'optPumlShowEmpty',
      'optPumlSkinparam',
      'plantUmlCode',
      'btnCopyPlantUml',
      'btnDownloadPuml',
      'mermaidCode',
      'btnCopyMermaid',
      'toast'
    ].forEach((id) => {
      el[id] = document.getElementById(id)
    })
    el.paneLeft = el.splitContainer
      ? el.splitContainer.querySelector('.pane-left')
      : null
  }

  let toastTimer = null
  function showToast(msg) {
    el.toast.textContent = msg
    el.toast.classList.add('show')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2800)
  }

  function sanitizeBaseFilename(name) {
    if (!name) return 'power-automate-flow'
    const withoutExt = name.replace(/\.json$/i, '')
    const clean = withoutExt
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
    return clean || 'power-automate-flow'
  }

  function updateSourceBadge(label) {
    state.sourceLabel = label || 'Clipboard JSON'
    el.activeSourceBadge.textContent = state.sourceLabel
    el.activeSourceBadge.title = `Sumber aktif: ${state.sourceLabel}`
    el.activeSourceBadge.classList.remove('hidden')
  }

  function processJsonInput(rawText, sourceName) {
    try {
      const result = window.PAFlowParser.parsePowerAutomateJson(rawText)
      state.parsedResult = result
      state.collapsedIds.clear()
      state.selectedNodeId = result.root.id
      el.rawJsonTextarea.value = rawText

      const label = sourceName || 'Clipboard JSON'
      state.sourceBaseName = sourceName
        ? sanitizeBaseFilename(sourceName)
        : 'power-automate-flow'
      updateSourceBadge(label)

      el.emptyState.classList.add('hidden')
      el.splitContainer.classList.remove('hidden')
      applyLeftPaneWidth(state.leftPaneWidth, false)
      el.btnCopySanitized.disabled = false

      if (result.format && result.format.label) {
        el.activeFormatBadge.textContent = result.format.label
        el.activeFormatBadge.title = `Format terdeteksi: ${result.format.label}`
        el.activeFormatBadge.classList.remove('hidden')
      }

      const s = result.stats
      const parts = []
      if (s.triggers > 0) parts.push(`${s.triggers} trigger`)
      parts.push(`${s.totalActions} actions`, `${s.containers} containers`)
      el.statsBadge.textContent = parts.join(' · ')

      renderAllOutputs()
      inspectNode(result.root)
      showToast(`Berhasil memuat ${s.totalActions} action (${label}).`)
    } catch (err) {
      console.error(err)
      showToast(`Error: ${err.message}`)
    }
  }

  function loadJsonFile(file) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      processJsonInput(ev.target.result, file.name)
      el.rawInputDrawer.classList.add('hidden')
    }
    reader.onerror = () => {
      showToast(`Gagal membaca file "${file.name}".`)
    }
    reader.readAsText(file, 'utf-8')
  }

  function triggerFilePicker() {
    el.fileJsonInput.value = ''
    el.fileJsonInput.click()
  }

  function renderAllOutputs() {
    if (!state.parsedResult) return
    renderTree()
    renderOutputsRightPane()
  }

  /* ========================================================================
     TREE VIEW RENDERING
     ======================================================================== */
  function nodeMatchesSearch(node, q) {
    if (!q) return true
    const hay =
      `${node.rawName} ${node.cleanName} ${node.displayType} ${node.rawType}`.toLowerCase()
    if (hay.includes(q)) return true
    return node.branches.some((b) =>
      b.stages.some((stage) =>
        stage.some((child) => nodeMatchesSearch(child, q))
      )
    )
  }

  function renderTree() {
    const root = state.parsedResult.root
    const q = state.searchQuery.trim().toLowerCase()
    el.treeContainer.innerHTML = ''

    function createTreeElement(node, stepLabel) {
      const wrapper = document.createElement('div')
      wrapper.className = 'tree-node'

      const isSelfMatch =
        !q ||
        `${node.rawName} ${node.cleanName} ${node.displayType} ${node.rawType}`
          .toLowerCase()
          .includes(q)
      const isBranchMatch = nodeMatchesSearch(node, q)
      if (q && !isBranchMatch) return null

      const hasChildren = node.branches.length > 0
      const isCollapsed = state.collapsedIds.has(node.id) && !q

      const row = document.createElement('div')
      row.className = 'tree-row'
      if (state.selectedNodeId === node.id) row.classList.add('selected')
      if (q && !isSelfMatch) row.classList.add('search-dimmed')

      const caret = document.createElement('span')
      caret.className = `tree-caret ${hasChildren ? (isCollapsed ? '' : 'expanded') : 'leaf'}`
      caret.innerHTML = '&#9654;'
      caret.addEventListener('click', (e) => {
        e.stopPropagation()
        if (!hasChildren) return
        if (state.collapsedIds.has(node.id)) state.collapsedIds.delete(node.id)
        else state.collapsedIds.add(node.id)
        renderTree()
      })

      const stepEl = document.createElement('span')
      stepEl.className = 'tree-step-num'
      stepEl.textContent = stepLabel

      const labelEl = document.createElement('span')
      labelEl.className = 'tree-label'
      labelEl.textContent = state.cleanNames ? node.cleanName : node.rawName

      const pill = document.createElement('span')
      pill.className = `type-pill pill-${node.category}`
      pill.textContent = node.displayType

      row.append(caret, stepEl, labelEl, pill)
      row.addEventListener('click', () => {
        state.selectedNodeId = node.id
        inspectNode(node)
        renderTree()
      })

      wrapper.appendChild(row)

      if (node.depth === 0 && node.runAfter.length > 0) {
        const entryNote = document.createElement('div')
        entryNote.className = 'tree-entry-note'
        const deps = node.runAfter
          .map(
            (d) =>
              `${state.cleanNames ? d.parentClean : d.parent} [${d.statuses.join(', ')}]`
          )
          .join(', ')
        entryNote.textContent = `Entry after: ${deps}`
        wrapper.appendChild(entryNote)
      }

      if (hasChildren && !isCollapsed) {
        const childrenBox = document.createElement('div')
        childrenBox.className = 'tree-children'

        node.branches.forEach((branch) => {
          if (node.branches.length > 1) {
            const bHeader = document.createElement('div')
            bHeader.className = `tree-branch-header ${branch.tagClass}`
            bHeader.textContent = branch.label
            childrenBox.appendChild(bHeader)
          }

          if (branch.isEmpty) {
            const emptyMsg = document.createElement('div')
            emptyMsg.className = 'tree-empty-branch'
            emptyMsg.textContent = '(No action / empty)'
            childrenBox.appendChild(emptyMsg)
          } else {
            const hasTriggerStage =
              node.rawType === 'Flow' &&
              branch.stages[0] &&
              branch.stages[0].some((n) => n.isTrigger)

            branch.stages.forEach((stage, sIdx) => {
              const isParallel = stage.length > 1
              stage.forEach((childNode, pIdx) => {
                const displayIdx = hasTriggerStage ? sIdx : sIdx + 1
                const badge = childNode.isTrigger
                  ? isParallel
                    ? `T${pIdx + 1}`
                    : 'T'
                  : isParallel
                    ? `${displayIdx}.${pIdx + 1}`
                    : `${displayIdx}.`
                const childEl = createTreeElement(childNode, badge)
                if (childEl) childrenBox.appendChild(childEl)
              })
            })
          }
        })

        wrapper.appendChild(childrenBox)
      }

      return wrapper
    }

    const treeEl = createTreeElement(root, '#')
    if (treeEl) {
      el.treeContainer.appendChild(treeEl)
    } else {
      el.treeContainer.innerHTML = `<div class="tree-empty-branch" style="padding:16px;">Tidak ada action yang cocok dengan kata kunci pencarian.</div>`
    }
  }

  function inspectNode(node) {
    el.inspectorTypeTag.className = `type-pill pill-${node.category}`
    el.inspectorTypeTag.textContent = node.displayType

    let extraRows = ''
    if (node.isTrigger && node.triggerParams && node.triggerParams.length > 0) {
      extraRows += `
    <span class="inspector-key">Trigger Inputs:</span>
    <span class="inspector-val">${escapeHtml(node.triggerParams.join(', '))}</span>
  `
    }
    if (node.switchExpr) {
      extraRows += `
    <span class="inspector-key">Switch Expr:</span>
    <span class="inspector-val">${escapeHtml(node.switchExpr)}</span>
  `
    }
    if (node.rawType === 'Flow' && node.flowMeta) {
      extraRows += `
    <span class="inspector-key">State / Conn:</span>
    <span class="inspector-val">${escapeHtml(node.flowMeta.state)} · ${escapeHtml(node.flowMeta.connections.join(', ') || '-')}</span>
  `
    }

    const depsText = node.isTrigger
      ? 'Flow Trigger (entry point)'
      : node.runAfter.length === 0
        ? 'Entry point (runAfter: {})'
        : node.runAfter
            .map(
              (d) =>
                `${state.cleanNames ? d.parentClean : d.parent} [${d.statuses.join(', ')}]`
            )
            .join(' ; ')

    el.inspectorBody.innerHTML = `
      <div class="inspector-grid">
        <span class="inspector-key">Nama Tampil:</span>
        <span class="inspector-val">${escapeHtml(node.cleanName)}</span>
        <span class="inspector-key">Key JSON:</span>
        <span class="inspector-val">${escapeHtml(node.rawName)}</span>
        <span class="inspector-key">Engine Type:</span>
        <span class="inspector-val">${escapeHtml(node.rawType)}</span>
        <span class="inspector-key">Run After:</span>
        <span class="inspector-val">${escapeHtml(depsText)}</span>
        ${extraRows}
      </div>
    `
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
  }

  /* ========================================================================
     LEFT PANEL
     ======================================================================== */
  const LEFT_PANE_STORAGE_KEY = 'pa_flow_viz_left_minimized'
  const LEFT_PANE_WIDTH_KEY = 'pa_flow_viz_left_width'
  const DEFAULT_LEFT_WIDTH = 380
  const MIN_LEFT_WIDTH = 240
  const MIN_RIGHT_WIDTH = 320
  const MAX_LEFT_RATIO = 0.65
  const SPLITTER_SIZE = 6

  function getMaxLeftWidth() {
    const rectW = el.splitContainer
      ? el.splitContainer.getBoundingClientRect().width
      : 0
    const totalW = rectW > 0 ? rectW : window.innerWidth
    if (totalW <= 0) return 680
    return Math.max(
      MIN_LEFT_WIDTH,
      Math.floor(
        Math.min(
          totalW * MAX_LEFT_RATIO,
          totalW - MIN_RIGHT_WIDTH - SPLITTER_SIZE
        )
      )
    )
  }

  function applyLeftPaneWidth(widthPx, persist = false) {
    const maxWidth = getMaxLeftWidth()
    const rawWidth = Number.isFinite(widthPx) ? widthPx : DEFAULT_LEFT_WIDTH
    const clamped = Math.round(
      Math.min(maxWidth, Math.max(MIN_LEFT_WIDTH, rawWidth))
    )

    if (persist) {
      state.leftPaneWidth = clamped
      try {
        localStorage.setItem(LEFT_PANE_WIDTH_KEY, String(clamped))
      } catch (_) {}
    } else {
      state.leftPaneWidth = Math.round(Math.max(MIN_LEFT_WIDTH, rawWidth))
    }

    if (el.splitContainer) {
      el.splitContainer.style.setProperty('--left-pane-width', `${clamped}px`)
    }
    if (el.paneSplitter) {
      el.paneSplitter.setAttribute('aria-valuemin', String(MIN_LEFT_WIDTH))
      el.paneSplitter.setAttribute('aria-valuemax', String(maxWidth))
      el.paneSplitter.setAttribute('aria-valuenow', String(clamped))
    }
  }

  function applyLeftPaneState(minimized, persist = true) {
    state.leftPaneMinimized = Boolean(minimized)
    el.splitContainer.classList.toggle(
      'left-minimized',
      state.leftPaneMinimized
    )
    el.btnRestoreLeft.classList.toggle('hidden', !state.leftPaneMinimized)
    el.btnMinimizeLeft.setAttribute(
      'aria-expanded',
      String(!state.leftPaneMinimized)
    )
    if (!state.leftPaneMinimized) {
      applyLeftPaneWidth(state.leftPaneWidth, false)
    }
    if (persist) {
      try {
        localStorage.setItem(
          LEFT_PANE_STORAGE_KEY,
          state.leftPaneMinimized ? '1' : '0'
        )
      } catch (_) {}
    }
  }

  function toggleLeftPane() {
    applyLeftPaneState(!state.leftPaneMinimized, true)
  }

  /* ========================================================================
     RIGHT PANE: VISUAL DIAGRAM, PLANTUML & MERMAID
     ======================================================================== */
  function renderOutputsRightPane() {
    const root = state.parsedResult.root

    const puml = window.PAFlowGenerators.generatePlantUml(root, {
      cleanNames: state.cleanNames,
      showTypes: state.pumlShowTypes,
      showEmpty: state.pumlShowEmpty,
      includeSkinparam: state.pumlSkinparam
    })
    el.plantUmlCode.textContent = puml

    const mermaid = window.PAFlowGenerators.generateMermaid(root, {
      cleanNames: state.cleanNames
    })
    el.mermaidCode.textContent = mermaid

    const svgHtml = window.PAFlowGenerators.renderOfflineSvgDiagram(root, {
      cleanNames: state.cleanNames,
      theme: state.theme
    })
    el.svgCanvasWrap.innerHTML = svgHtml
    applyZoom()
  }

  function applyZoom() {
    el.svgCanvasWrap.style.transform = `scale(${state.zoom})`
    el.zoomLevelLabel.textContent = `${Math.round(state.zoom * 100)}%`
  }

  function collectAllContainerIds(node, set) {
    if (node.isContainer) set.add(node.id)
    node.branches.forEach((b) =>
      b.stages.forEach((st) =>
        st.forEach((c) => collectAllContainerIds(c, set))
      )
    )
  }

  /* ========================================================================
     EVENT LISTENERS
     ======================================================================== */
  function bindEvents() {
    // 1. Global Ctrl+V Paste di mana saja
    window.addEventListener('paste', (e) => {
      const activeTag = document.activeElement
        ? document.activeElement.tagName
        : ''
      if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return

      const text = e.clipboardData ? e.clipboardData.getData('text') : ''
      if (text) {
        e.preventDefault()
        processJsonInput(text, 'Clipboard JSON')
      }
    })

    // 2. Tombol Paste Clipboard API
    async function handleClipboardButton() {
      try {
        const text = await navigator.clipboard.readText()
        if (text) {
          processJsonInput(text, 'Clipboard JSON')
        } else {
          showToast('Clipboard kosong.')
        }
      } catch (err) {
        el.rawInputDrawer.classList.remove('hidden')
        el.rawJsonTextarea.focus()
        showToast('Tekan Ctrl+V di kotak input yang terbuka.')
      }
    }

    el.btnPasteClipboard.addEventListener('click', handleClipboardButton)
    el.btnEmptyPaste.addEventListener('click', handleClipboardButton)

    // 3. File Picker ("Pilih File JSON")
    el.btnOpenFile.addEventListener('click', triggerFilePicker)
    el.btnEmptyOpenFile.addEventListener('click', triggerFilePicker)
    el.btnDrawerOpenFile.addEventListener('click', triggerFilePicker)
    el.fileJsonInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0]
      if (file) loadJsonFile(file)
    })

    // 4. Drag & Drop file JSON dengan visual overlay
    let dragCounter = 0
    window.addEventListener('dragenter', (e) => {
      if (
        e.dataTransfer &&
        Array.from(e.dataTransfer.types || []).includes('Files')
      ) {
        dragCounter++
        el.dropOverlay.classList.remove('hidden')
      }
    })
    window.addEventListener('dragleave', (e) => {
      if (
        e.dataTransfer &&
        Array.from(e.dataTransfer.types || []).includes('Files')
      ) {
        dragCounter = Math.max(0, dragCounter - 1)
        if (dragCounter === 0) el.dropOverlay.classList.add('hidden')
      }
    })
    window.addEventListener('dragover', (e) => e.preventDefault())
    window.addEventListener('drop', (e) => {
      e.preventDefault()
      dragCounter = 0
      el.dropOverlay.classList.add('hidden')
      const file =
        e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]
      if (file) loadJsonFile(file)
    })

    // 5. Manual Input Drawer
    el.btnToggleRawInput.addEventListener('click', () => {
      el.rawInputDrawer.classList.toggle('hidden')
      if (!el.rawInputDrawer.classList.contains('hidden'))
        el.rawJsonTextarea.focus()
    })
    el.btnCloseDrawer.addEventListener('click', () =>
      el.rawInputDrawer.classList.add('hidden')
    )
    el.btnParseManual.addEventListener('click', () => {
      processJsonInput(el.rawJsonTextarea.value, 'Input Manual')
      el.rawInputDrawer.classList.add('hidden')
    })

    // 6. Load Sample
    const loadSample = () =>
      processJsonInput(JSON.stringify(SAMPLE_JSON, null, 2), 'Sample JSON')
    el.btnLoadSample.addEventListener('click', loadSample)
    el.btnEmptySample.addEventListener('click', loadSample)

    // 7. Copy Sanitized JSON
    el.btnCopySanitized.addEventListener('click', async () => {
      if (!state.parsedResult) return
      const sanitized = window.PAFlowParser.sanitizePowerAutomateJson(
        state.parsedResult.raw
      )
      await navigator.clipboard.writeText(JSON.stringify(sanitized, null, 2))
      showToast('Sanitized JSON berhasil disalin ke clipboard!')
    })

    // 8. Theme Toggle
    el.btnThemeToggle.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark'
      document.documentElement.setAttribute('data-theme', state.theme)
      if (state.parsedResult) renderOutputsRightPane()
    })

    // 9. Tree Controls
    el.chkCleanNames.addEventListener('change', (e) => {
      state.cleanNames = e.target.checked
      renderAllOutputs()
    })

    el.btnExpandAll.addEventListener('click', () => {
      state.collapsedIds.clear()
      renderTree()
    })

    el.btnCollapseAll.addEventListener('click', () => {
      if (!state.parsedResult) return
      collectAllContainerIds(state.parsedResult.root, state.collapsedIds)
      state.collapsedIds.delete(state.parsedResult.root.id)
      renderTree()
    })

    el.treeSearchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value
      el.btnClearSearch.classList.toggle('hidden', !state.searchQuery)
      renderTree()
    })

    el.btnClearSearch.addEventListener('click', () => {
      state.searchQuery = ''
      el.treeSearchInput.value = ''
      el.btnClearSearch.classList.add('hidden')
      renderTree()
    })

    // 10. Right Pane Tab Switching
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => {
          b.classList.remove('active')
          b.setAttribute('aria-selected', 'false')
        })
        document
          .querySelectorAll('.tab-panel')
          .forEach((p) => p.classList.add('hidden'))

        btn.classList.add('active')
        btn.setAttribute('aria-selected', 'true')
        const targetId = btn.getAttribute('data-tab')
        document.getElementById(targetId).classList.remove('hidden')

        el.visualToolbar.classList.toggle('hidden', targetId !== 'tabVisual')
        el.plantUmlToolbar.classList.toggle(
          'hidden',
          targetId !== 'tabPlantUml'
        )
        el.mermaidToolbar.classList.toggle('hidden', targetId !== 'tabMermaid')
      })
    })

    // 11. PlantUML Options & Copy/Download
    ;[el.optPumlShowTypes, el.optPumlShowEmpty, el.optPumlSkinparam].forEach(
      (chk) => {
        chk.addEventListener('change', () => {
          state.pumlShowTypes = el.optPumlShowTypes.checked
          state.pumlShowEmpty = el.optPumlShowEmpty.checked
          state.pumlSkinparam = el.optPumlSkinparam.checked
          if (state.parsedResult) renderOutputsRightPane()
        })
      }
    )

    el.btnCopyPlantUml.addEventListener('click', async () => {
      await navigator.clipboard.writeText(el.plantUmlCode.textContent)
      showToast('Kode PlantUML disalin ke clipboard!')
    })

    el.btnDownloadPuml.addEventListener('click', () => {
      const blob = new Blob([el.plantUmlCode.textContent], {
        type: 'text/plain;charset=utf-8'
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${state.sourceBaseName}.puml`
      a.click()
      URL.revokeObjectURL(url)
    })

    el.btnCopyMermaid.addEventListener('click', async () => {
      await navigator.clipboard.writeText(el.mermaidCode.textContent)
      showToast('Kode Mermaid disalin ke clipboard!')
    })

    // 12. SVG Zoom & Drag-to-Pan & Export
    el.btnZoomIn.addEventListener('click', () => {
      state.zoom = Math.min(2.2, +(state.zoom + 0.15).toFixed(2))
      applyZoom()
    })
    el.btnZoomOut.addEventListener('click', () => {
      state.zoom = Math.max(0.4, +(state.zoom - 0.15).toFixed(2))
      applyZoom()
    })
    el.btnZoomReset.addEventListener('click', () => {
      state.zoom = 1
      applyZoom()
    })

    el.btnDownloadSvg.addEventListener('click', () => {
      const svgContent = el.svgCanvasWrap.innerHTML
      if (!svgContent) return
      const blob = new Blob([svgContent], {
        type: 'image/svg+xml;charset=utf-8'
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${state.sourceBaseName}.svg`
      a.click()
      URL.revokeObjectURL(url)
    })

    let isPanning = false
    let startX = 0
    let startY = 0
    let scrollLeft = 0
    let scrollTop = 0

    el.svgViewport.addEventListener('mousedown', (e) => {
      isPanning = true
      startX = e.pageX - el.svgViewport.offsetLeft
      startY = e.pageY - el.svgViewport.offsetTop
      scrollLeft = el.svgViewport.scrollLeft
      scrollTop = el.svgViewport.scrollTop
    })
    window.addEventListener('mouseup', () => (isPanning = false))
    el.svgViewport.addEventListener('mousemove', (e) => {
      if (!isPanning) return
      e.preventDefault()
      const x = e.pageX - el.svgViewport.offsetLeft
      const y = e.pageY - el.svgViewport.offsetTop
      el.svgViewport.scrollLeft = scrollLeft - (x - startX)
      el.svgViewport.scrollTop = scrollTop - (y - startY)
    })

    el.btnMinimizeLeft.addEventListener('click', () =>
      applyLeftPaneState(true, true)
    )
    el.btnRestoreLeft.addEventListener('click', () =>
      applyLeftPaneState(false, true)
    )

    window.addEventListener('keydown', (e) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'b'
      ) {
        const activeTag = document.activeElement
          ? document.activeElement.tagName
          : ''
        if (activeTag === 'INPUT' || activeTag === 'TEXTAREA') return
        if (el.splitContainer.classList.contains('hidden')) return
        e.preventDefault()
        toggleLeftPane()
      }
    })

    // 13. Draggable Splitter (Resize Panel Kiri)
    if (el.paneSplitter) {
      let isDraggingSplitter = false
      let dragStartX = 0
      let dragStartWidth = 0

      el.paneSplitter.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || state.leftPaneMinimized) return
        e.preventDefault()
        e.stopPropagation()

        isDraggingSplitter = true
        dragStartX = e.clientX
        dragStartWidth = el.paneLeft
          ? el.paneLeft.getBoundingClientRect().width
          : state.leftPaneWidth

        el.paneSplitter.classList.add('is-dragging')
        el.splitContainer.classList.add('is-resizing')
        document.body.classList.add('is-resizing-col')
        try {
          el.paneSplitter.setPointerCapture(e.pointerId)
        } catch (_) {}
      })

      el.paneSplitter.addEventListener('pointermove', (e) => {
        if (!isDraggingSplitter) return
        const deltaX = e.clientX - dragStartX
        applyLeftPaneWidth(dragStartWidth + deltaX, false)
      })

      const stopSplitterDrag = (e) => {
        if (!isDraggingSplitter) return
        isDraggingSplitter = false

        el.paneSplitter.classList.remove('is-dragging')
        el.splitContainer.classList.remove('is-resizing')
        document.body.classList.remove('is-resizing-col')

        if (e && e.pointerId !== undefined) {
          try {
            if (el.paneSplitter.hasPointerCapture(e.pointerId)) {
              el.paneSplitter.releasePointerCapture(e.pointerId)
            }
          } catch (_) {}
        }

        // Simpan sekali saat drag selesai (bukan tiap piksel)
        applyLeftPaneWidth(state.leftPaneWidth, true)
      }

      el.paneSplitter.addEventListener('pointerup', stopSplitterDrag)
      el.paneSplitter.addEventListener('pointercancel', stopSplitterDrag)
      el.paneSplitter.addEventListener('lostpointercapture', stopSplitterDrag)

      el.paneSplitter.addEventListener('dblclick', () => {
        if (state.leftPaneMinimized) return
        applyLeftPaneWidth(DEFAULT_LEFT_WIDTH, true)
        showToast('Lebar panel kiri direset.')
      })

      el.paneSplitter.addEventListener('keydown', (e) => {
        if (state.leftPaneMinimized) return
        const step = e.shiftKey ? 48 : 16
        const currentWidth = el.paneLeft
          ? el.paneLeft.getBoundingClientRect().width
          : state.leftPaneWidth

        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          applyLeftPaneWidth(currentWidth - step, true)
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          applyLeftPaneWidth(currentWidth + step, true)
        } else if (e.key === 'Home') {
          e.preventDefault()
          applyLeftPaneWidth(MIN_LEFT_WIDTH, true)
        } else if (e.key === 'End') {
          e.preventDefault()
          applyLeftPaneWidth(getMaxLeftWidth(), true)
        } else if (e.key === 'Enter' || e.key === '0') {
          e.preventDefault()
          applyLeftPaneWidth(DEFAULT_LEFT_WIDTH, true)
        }
      })

      window.addEventListener('resize', () => {
        if (el.splitContainer.classList.contains('hidden')) return
        if (state.leftPaneMinimized) return
        applyLeftPaneWidth(state.leftPaneWidth, false)
      })
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    cacheElements()
    let savedMin = false
    let savedWidth = DEFAULT_LEFT_WIDTH
    try {
      savedMin = localStorage.getItem(LEFT_PANE_STORAGE_KEY) === '1'
      const rawWidth = localStorage.getItem(LEFT_PANE_WIDTH_KEY)
      if (rawWidth !== null && rawWidth !== '') {
        const parsedWidth = Number(rawWidth)
        if (Number.isFinite(parsedWidth)) savedWidth = parsedWidth
      }
    } catch (_) {}
    applyLeftPaneWidth(savedWidth, false)
    applyLeftPaneState(savedMin, false)
    bindEvents()
  })
})()
