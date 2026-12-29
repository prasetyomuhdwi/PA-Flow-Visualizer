/**
 * generators.js
 * Mengonversi AST Power Automate menjadi:
 * 1. Kode PlantUML (Activity Diagram Beta syntax)
 * 2. Kode Mermaid (flowchart TD)
 * 3. Visual Flowchart SVG interaktif 100% offline
 */

;(function (global) {
  'use strict'

  function escapePlantUmlText(str) {
    return String(str || '')
      .replace(/;/g, ',')
      .replace(/\|/g, '/')
      .replace(/:/g, ' -')
      .replace(/\n/g, ' ')
  }

  function getLabel(node, cleanNames) {
    return cleanNames ? node.cleanName : node.rawName
  }

  function getFailureEdgeLabel(node) {
    const statuses = []
    ;(node.runAfter || []).forEach((d) => {
      ;(d.statuses || []).forEach((s) => {
        if (
          (s === 'Failed' || s === 'TimedOut' || s === 'Aborted') &&
          !statuses.includes(s)
        ) {
          statuses.push(s)
        }
      })
    })
    return statuses.length > 0
      ? statuses.join(' / ')
      : 'Failed / TimedOut / Aborted'
  }

  /* ========================================================================
     1. PLANTUML GENERATOR (Activity Diagram)
     ======================================================================== */

  function generatePlantUml(rootNode, options = {}) {
    const cleanNames = options.cleanNames !== false
    const showTypes = options.showTypes !== false
    const showEmpty = options.showEmpty !== false
    const includeSkinparam = options.includeSkinparam !== false

    const lines = ['@startuml']

    if (includeSkinparam) {
      lines.push('skinparam shadowing false')
      lines.push('skinparam defaultFontName Inter, Segoe UI, Arial')
      lines.push('skinparam defaultFontSize 12')
      lines.push('skinparam activity {')
      lines.push('  BackgroundColor #F8FAFC')
      lines.push('  BorderColor #334155')
      lines.push('  FontColor #0F172A')
      lines.push('  DiamondBackgroundColor #EEF2FF')
      lines.push('  DiamondBorderColor #4F46E5')
      lines.push('}')
      lines.push('skinparam partition {')
      lines.push('  BackgroundColor #FFFFFF')
      lines.push('  BorderColor #D97706')
      lines.push('}')
      lines.push('')
    }

    // Jika root memiliki external runAfter (seperti Initialize_variable_:_varSuccess)
    if (rootNode.runAfter && rootNode.runAfter.length > 0) {
      const deps = rootNode.runAfter
        .map(
          (d) =>
            `${cleanNames ? d.parentClean : d.parent} [${d.statuses.join(', ')}]`
        )
        .join(', ')
      lines.push(`note right: Entry after: ${escapePlantUmlText(deps)}`)
    }

    function formatCardLabel(node) {
      const title = escapePlantUmlText(getLabel(node, cleanNames))
      if (!showTypes) return title
      return `${title}\n//[${escapePlantUmlText(node.displayType)}]//`
    }

    function renderStages(stages, indent) {
      stages.forEach((stage) => {
        if (stage.length === 1) {
          renderNode(stage[0], indent)
        } else if (stage.length > 1) {
          lines.push(`${indent}fork`)
          stage.forEach((parallelNode, idx) => {
            if (idx > 0) lines.push(`${indent}fork again`)
            renderNode(parallelNode, indent + '  ')
          })
          lines.push(`${indent}end fork`)
        }
      })
    }

    function renderNode(node, indent) {
      // Penanda jalur error (Failed / TimedOut)
      if (node.hasFailureTrigger) {
        lines.push(
          `${indent}-[#EF4444,dashed]-> [${escapePlantUmlText(getFailureEdgeLabel(node))}];`
        )
      }

      if (node.rawType === 'Flow' || node.rawType === 'Scope') {
        const title = getLabel(node, cleanNames).replace(/"/g, "'")
        const isFlow = node.rawType === 'Flow'
        const colorSuffix = node.hasFailureTrigger
          ? ' #FFF1F2'
          : isFlow
            ? ' #EFF6FF'
            : ''
        const header = isFlow ? `${title} (${node.displayType})` : title
        lines.push(`${indent}partition "${header}"${colorSuffix} {`)
        const bodyBranch = node.branches[0]
        if (bodyBranch && !bodyBranch.isEmpty) {
          renderStages(bodyBranch.stages, indent + '  ')
        } else if (showEmpty) {
          lines.push(`${indent}  :(Empty ${isFlow ? 'Flow' : 'Scope'});`)
        }
        lines.push(`${indent}}`)
      } else if (node.isTrigger) {
        lines.push(`${indent}#CCFBF1:${formatCardLabel(node)};`)
      } else if (node.rawType === 'Foreach' || node.rawType === 'Until') {
        const label = formatCardLabel(node)
        lines.push(`${indent}repeat :${label};`)
        const bodyBranch = node.branches[0]
        if (bodyBranch && !bodyBranch.isEmpty) {
          renderStages(bodyBranch.stages, indent + '  ')
        } else if (showEmpty) {
          lines.push(`${indent}  :(Empty Loop);`)
        }
        const loopCond =
          node.rawType === 'Foreach' ? 'next item?' : 'until condition met?'
        lines.push(`${indent}repeat while (${loopCond})`)
      } else if (node.rawType === 'If') {
        const label = formatCardLabel(node)
        const yesBranch = node.branches.find((b) => b.key === 'yes')
        const noBranch = node.branches.find((b) => b.key === 'no')

        lines.push(`${indent}if (${label}) then (Yes)`)
        if (yesBranch && !yesBranch.isEmpty) {
          renderStages(yesBranch.stages, indent + '  ')
        } else if (showEmpty) {
          lines.push(`${indent}  #E2E8F0:(No action);`)
        }

        if (noBranch && (!noBranch.isEmpty || showEmpty)) {
          lines.push(`${indent}else (No)`)
          if (!noBranch.isEmpty) {
            renderStages(noBranch.stages, indent + '  ')
          } else {
            lines.push(`${indent}  #E2E8F0:(No action);`)
          }
        }
        lines.push(`${indent}endif`)
      } else if (node.rawType === 'Switch') {
        const label = formatCardLabel(node)
        lines.push(`${indent}switch (${label})`)
        node.branches.forEach((b) => {
          const caseTitle = b.label.replace(/"/g, "'")
          lines.push(`${indent}case ( ${caseTitle} )`)
          if (!b.isEmpty) {
            renderStages(b.stages, indent + '  ')
          } else if (showEmpty) {
            lines.push(`${indent}  #E2E8F0:(No action);`)
          }
        })
        lines.push(`${indent}endswitch`)
      } else {
        // Leaf Action
        const bgPrefix = node.hasFailureTrigger ? '#FEE2E2' : ''
        lines.push(`${indent}${bgPrefix}:${formatCardLabel(node)};`)
      }
    }

    renderNode(rootNode, '')
    lines.push('@enduml')
    return lines.join('\n')
  }

  /* ========================================================================
     2. MERMAID GENERATOR (flowchart TD)
     ======================================================================== */
  function generateMermaid(rootNode, options = {}) {
    const cleanNames = options.cleanNames !== false
    const lines = ['flowchart TD']
    let idCounter = 1
    const nextId = (prefix) => `${prefix}_${idCounter++}`
    const esc = (s) =>
      String(s || '')
        .replace(/"/g, "'")
        .replace(/[\[\]\(\)\{\}]/g, ' ')
        .replace(/\|/g, '/')

    function walkNode(node, prevIds, edgeLabel) {
      const title = esc(getLabel(node, cleanNames))
      const sub = esc(node.displayType)

      if (node.isTrigger) {
        const trgId = nextId('TRG')
        lines.push(`  ${trgId}(["<b>${title}</b><br/><i>${sub}</i>"])`)
        prevIds.forEach((pid) => {
          lines.push(
            edgeLabel
              ? `  ${pid} -->|${esc(edgeLabel)}| ${trgId}`
              : `  ${pid} --> ${trgId}`
          )
        })
        return [trgId]
      }

      if (node.rawType === 'If') {
        const condId = nextId('IF')
        lines.push(`  ${condId}{"${title}<br/><i>${sub}</i>"}`)
        prevIds.forEach((pid) => {
          const lbl = node.hasFailureTrigger
            ? getFailureEdgeLabel(node)
            : edgeLabel
          const arrow = node.hasFailureTrigger ? '-.->' : '-->'
          lines.push(
            lbl
              ? `  ${pid} ${arrow}|${esc(lbl)}| ${condId}`
              : `  ${pid} ${arrow} ${condId}`
          )
        })

        const exitIds = []
        const yesBranch = node.branches.find((b) => b.key === 'yes')
        const noBranch = node.branches.find((b) => b.key === 'no')

        if (yesBranch && !yesBranch.isEmpty) {
          exitIds.push(...walkStages(yesBranch.stages, [condId], 'Yes'))
        } else {
          const emptyYes = nextId('EMPTY')
          lines.push(`  ${emptyYes}(["No action"])`)
          lines.push(`  ${condId} -->|Yes| ${emptyYes}`)
          exitIds.push(emptyYes)
        }

        if (noBranch && !noBranch.isEmpty) {
          exitIds.push(...walkStages(noBranch.stages, [condId], 'No'))
        } else {
          const emptyNo = nextId('EMPTY')
          lines.push(`  ${emptyNo}(["No action"])`)
          lines.push(`  ${condId} -->|No| ${emptyNo}`)
          exitIds.push(emptyNo)
        }
        return exitIds
      }

      if (node.rawType === 'Switch') {
        const swId = nextId('SW')
        lines.push(`  ${swId}{{"${title}<br/><i>${sub}</i>"}}`)
        prevIds.forEach((pid) => {
          const lbl = node.hasFailureTrigger
            ? getFailureEdgeLabel(node)
            : edgeLabel
          const arrow = node.hasFailureTrigger ? '-.->' : '-->'
          lines.push(
            lbl
              ? `  ${pid} ${arrow}|${esc(lbl)}| ${swId}`
              : `  ${pid} ${arrow} ${swId}`
          )
        })

        const exitIds = []
        node.branches.forEach((branch) => {
          const bLabel = esc(branch.label)
          if (!branch.isEmpty) {
            exitIds.push(...walkStages(branch.stages, [swId], bLabel))
          } else {
            const emptyId = nextId('EMPTY')
            lines.push(`  ${emptyId}(["No action"])`)
            lines.push(`  ${swId} -->|${bLabel}| ${emptyId}`)
            exitIds.push(emptyId)
          }
        })
        return exitIds
      }

      if (node.isContainer && node.branches.length > 0) {
        const sgId = nextId('SG')
        lines.push(`  subgraph ${sgId} ["${title} (${sub})"]`)
        const body = node.branches[0]
        let exits = prevIds
        if (body && !body.isEmpty) {
          const effectiveLabel = node.hasFailureTrigger
            ? getFailureEdgeLabel(node)
            : edgeLabel
          exits = walkStages(body.stages, prevIds, effectiveLabel)
        } else {
          const emptyNode = nextId('EMPTY')
          lines.push(`    ${emptyNode}(["Empty"])`)
          exits = [emptyNode]
        }
        lines.push('  end')
        return exits
      }

      const actId = nextId('ACT')
      lines.push(`  ${actId}["<b>${title}</b><br/><i>${sub}</i>"]`)
      prevIds.forEach((pid) => {
        const lbl = node.hasFailureTrigger
          ? getFailureEdgeLabel(node)
          : edgeLabel
        const arrow = node.hasFailureTrigger ? '-.->' : '-->'
        lines.push(
          lbl
            ? `  ${pid} ${arrow}|${esc(lbl)}| ${actId}`
            : `  ${pid} ${arrow} ${actId}`
        )
      })
      return [actId]
    }

    function walkStages(stages, initialPrevIds, firstEdgeLabel) {
      let currentPrev = initialPrevIds
      let pendingLabel = firstEdgeLabel

      stages.forEach((stage) => {
        const nextPrev = []
        stage.forEach((node) => {
          const exits = walkNode(node, currentPrev, pendingLabel)
          nextPrev.push(...exits)
        })
        currentPrev = nextPrev
        pendingLabel = null
      })
      return currentPrev
    }

    const startId = nextId('START')
    lines.push(`  ${startId}((Start))`)
    const finalIds = walkNode(rootNode, [startId], null)
    const endId = nextId('END')
    lines.push(`  ${endId}((End))`)
    finalIds.forEach((fid) => lines.push(`  ${fid} --> ${endId}`))

    return lines.join('\n')
  }

  /* ========================================================================
     3. OFFLINE INTERACTIVE SVG FLOWCHART RENDERER (Zero External Dependency)
     ======================================================================== */
  const CATEGORY_COLORS = {
    flow: {
      stroke: '#2563eb',
      fill: 'rgba(37, 99, 235, 0.06)',
      badge: '#2563eb'
    },
    trigger: {
      stroke: '#0d9488',
      fill: 'rgba(13, 148, 136, 0.12)',
      badge: '#0d9488'
    },
    scope: {
      stroke: '#d97706',
      fill: 'rgba(217, 119, 6, 0.08)',
      badge: '#d97706'
    },
    loop: {
      stroke: '#059669',
      fill: 'rgba(5, 150, 105, 0.08)',
      badge: '#059669'
    },
    if: {
      stroke: '#6366f1',
      fill: 'rgba(99, 102, 241, 0.10)',
      badge: '#6366f1'
    },
    conn: {
      stroke: '#0284c7',
      fill: 'rgba(2, 132, 199, 0.10)',
      badge: '#0284c7'
    },
    var: {
      stroke: '#9333ea',
      fill: 'rgba(147, 51, 234, 0.10)',
      badge: '#9333ea'
    },
    default: {
      stroke: '#64748b',
      fill: 'rgba(100, 116, 139, 0.10)',
      badge: '#64748b'
    },
    fail: {
      stroke: '#ef4444',
      fill: 'rgba(239, 68, 68, 0.10)',
      badge: '#ef4444'
    }
  }

  function renderOfflineSvgDiagram(rootNode, options = {}) {
    const cleanNames = options.cleanNames !== false
    const isDark = options.theme !== 'light'

    const palette = {
      cardBg: isDark ? '#1e222e' : '#ffffff',
      textMain: isDark ? '#f1f5f9' : '#0f172a',
      textSub: isDark ? '#94a3b8' : '#475569',
      line: isDark ? '#475569' : '#94a3b8',
      emptyBg: isDark ? '#161922' : '#f1f5f9'
    }

    const CFG = {
      nodeW: 230,
      nodeH: 54,
      gapY: 26,
      gapX: 28,
      padX: 18,
      padTop: 38,
      padBottom: 18
    }

    function truncate(str, max) {
      return str.length > max ? str.slice(0, max - 1) + '…' : str
    }

    // Pass 1: Hitung ukuran bounding-box tiap node secara bottom-up
    function measureNode(node) {
      if (!node.isContainer || node.branches.length === 0) {
        return { kind: 'leaf', node, w: CFG.nodeW, h: CFG.nodeH }
      }

      // Single-body container (Flow, Scope, Foreach, Until)
      if (node.branches.length === 1) {
        const b = node.branches[0]
        const measuredStages = measureStages(b.stages)
        const innerW = measuredStages.w || CFG.nodeW
        const innerH = measuredStages.h || 34
        return {
          kind: 'single-container',
          node,
          branch: b,
          stages: measuredStages,
          w: innerW + CFG.padX * 2,
          h: CFG.padTop + innerH + CFG.padBottom
        }
      }

      // Multi-branch container (If, Switch)
      const measuredBranches = node.branches.map((b) => {
        const ms = measureStages(b.stages)
        const minBranchW = Math.max(
          150,
          String(b.label || '').length * 6.4 + 34
        )
        return {
          branch: b,
          stages: ms,
          w: Math.max(ms.w || minBranchW, minBranchW),
          h: ms.h || 34
        }
      })

      const totalBranchesW =
        measuredBranches.reduce((acc, b) => acc + b.w, 0) +
        CFG.gapX * (measuredBranches.length - 1)
      const maxBranchH = Math.max(...measuredBranches.map((b) => b.h))

      return {
        kind: 'multi-container',
        node,
        branches: measuredBranches,
        w: Math.max(CFG.nodeW, totalBranchesW) + CFG.padX * 2,
        h: CFG.padTop + 26 + maxBranchH + CFG.padBottom
      }
    }

    function measureStages(stages) {
      if (!stages || stages.length === 0) {
        return { items: [], w: 0, h: 0 }
      }

      const items = stages.map((stage) => {
        const nodes = stage.map(measureNode)
        const stageW =
          nodes.reduce((acc, n) => acc + n.w, 0) + CFG.gapX * (nodes.length - 1)
        const stageH = Math.max(...nodes.map((n) => n.h))
        return { nodes, w: stageW, h: stageH }
      })

      const w = Math.max(...items.map((s) => s.w))
      const h =
        items.reduce((acc, s) => acc + s.h, 0) + CFG.gapY * (items.length - 1)
      return { items, w, h }
    }

    const layoutRoot = measureNode(rootNode)
    const margin = 24
    const totalW = layoutRoot.w + margin * 2
    const totalH = layoutRoot.h + margin * 2

    const svgParts = []
    svgParts.push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}" style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">`
    )
    svgParts.push(`<defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="${palette.line}" />
      </marker>
      <marker id="arrow-fail" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#ef4444" />
      </marker>
    </defs>`)

    function escXml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
    }

    function drawArrow(x1, y1, x2, y2, isFail) {
      const color = isFail ? '#ef4444' : palette.line
      const dash = isFail ? ` stroke-dasharray="5,4"` : ''
      const marker = isFail ? 'url(#arrow-fail)' : 'url(#arrow)'
      if (Math.abs(x1 - x2) < 1) {
        svgParts.push(
          `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="1.6"${dash} marker-end="${marker}" />`
        )
      } else {
        const midY = y1 + (y2 - y1) / 2
        svgParts.push(
          `<path d="M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="1.6"${dash} marker-end="${marker}" />`
        )
      }
    }

    function drawStages(measuredStages, centerX, startY) {
      if (!measuredStages.items || measuredStages.items.length === 0) {
        svgParts.push(
          `<rect x="${centerX - 65}" y="${startY}" width="130" height="28" rx="6" fill="${palette.emptyBg}" stroke="${palette.line}" stroke-dasharray="3,3" />`
        )
        svgParts.push(
          `<text x="${centerX}" y="${startY + 18}" text-anchor="middle" font-size="11" font-style="italic" fill="${palette.textSub}">(No action)</text>`
        )
        return
      }

      let curY = startY
      let prevAnchors = null

      measuredStages.items.forEach((stageItem) => {
        let curX = centerX - stageItem.w / 2
        const currentTopAnchors = []
        const nextBottomAnchors = []

        stageItem.nodes.forEach((nLayout) => {
          const nodeCenterX = curX + nLayout.w / 2
          drawNode(nLayout, curX, curY)
          currentTopAnchors.push({
            x: nodeCenterX,
            y: curY,
            isFail: nLayout.node.hasFailureTrigger
          })
          nextBottomAnchors.push({ x: nodeCenterX, y: curY + nLayout.h })
          curX += nLayout.w + CFG.gapX
        })

        if (prevAnchors) {
          prevAnchors.forEach((from) => {
            currentTopAnchors.forEach((to) => {
              drawArrow(from.x, from.y, to.x, to.y - 2, to.isFail)
            })
          })
        }

        prevAnchors = nextBottomAnchors
        curY += stageItem.h + CFG.gapY
      })
    }

    function drawNode(layout, x, y) {
      const node = layout.node
      const colors = CATEGORY_COLORS[node.category] || CATEGORY_COLORS.default
      const title = truncate(
        getLabel(node, cleanNames),
        layout.kind === 'leaf' ? 30 : 42
      )
      const sub = truncate(node.displayType, 32)

      if (layout.kind === 'leaf') {
        const rx = node.isTrigger ? 20 : 8
        const textX = node.isTrigger ? x + 20 : x + 14
        const cardFill = node.isTrigger ? colors.fill : palette.cardBg
        svgParts.push(
          `<rect x="${x}" y="${y}" width="${layout.w}" height="${layout.h}" rx="${rx}" fill="${cardFill}" stroke="${colors.stroke}" stroke-width="1.6" />`
        )
        if (!node.isTrigger) {
          svgParts.push(
            `<rect x="${x}" y="${y}" width="5" height="${layout.h}" rx="2" fill="${colors.badge}" />`
          )
        }
        svgParts.push(
          `<text x="${textX}" y="${y + 22}" font-size="12" font-weight="600" fill="${palette.textMain}">${escXml(title)}</text>`
        )
        svgParts.push(
          `<text x="${textX}" y="${y + 40}" font-size="10.5" fill="${palette.textSub}">${escXml(sub)}</text>`
        )
        return
      }

      // Container frame (Flow, Scope, Foreach, If, Switch)
      const dash = node.rawType === 'Scope' ? ` stroke-dasharray="6,4"` : ''
      svgParts.push(
        `<rect x="${x}" y="${y}" width="${layout.w}" height="${layout.h}" rx="10" fill="${colors.fill}" stroke="${colors.stroke}" stroke-width="1.6"${dash} />`
      )
      svgParts.push(
        `<rect x="${x}" y="${y}" width="${layout.w}" height="28" rx="10" fill="${colors.stroke}" />`
      )
      svgParts.push(
        `<text x="${x + 12}" y="${y + 18}" font-size="11.5" font-weight="700" fill="#ffffff">${escXml(title)} · ${escXml(sub)}</text>`
      )

      if (layout.kind === 'single-container') {
        drawStages(layout.stages, x + layout.w / 2, y + CFG.padTop)
      } else if (layout.kind === 'multi-container') {
        const totalBranchesW =
          layout.branches.reduce((acc, b) => acc + b.w, 0) +
          CFG.gapX * (layout.branches.length - 1)
        let bx = x + (layout.w - totalBranchesW) / 2
        const headerY = y + CFG.padTop

        layout.branches.forEach((bItem) => {
          const bCenterX = bx + bItem.w / 2
          const isYes = bItem.branch.key === 'yes'
          const isNo = bItem.branch.key === 'no'
          const pillColor = isYes ? '#10b981' : isNo ? '#f43f5e' : '#8b5cf6'

          const pillText = bItem.branch.label || ''
          const pillW = Math.min(
            bItem.w - 8,
            Math.max(96, pillText.length * 6.4 + 22)
          )
          svgParts.push(
            `<rect x="${bCenterX - pillW / 2}" y="${headerY}" width="${pillW}" height="20" rx="10" fill="${pillColor}" />`
          )
          svgParts.push(
            `<text x="${bCenterX}" y="${headerY + 14}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#ffffff">${escXml(pillText)}</text>`
          )

          drawStages(bItem.stages, bCenterX, headerY + 28)
          bx += bItem.w + CFG.gapX
        })
      }
    }

    drawNode(layoutRoot, margin, margin)
    svgParts.push('</svg>')
    return svgParts.join('\n')
  }

  global.PAFlowGenerators = {
    generatePlantUml,
    generateMermaid,
    renderOfflineSvgDiagram
  }
})(window)
