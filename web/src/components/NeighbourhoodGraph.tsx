import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import type { Item, Verdict, EntityRef } from '../types/data';
import { RELATION_LABELS, VERDICT_LABELS } from '../types/data';
import { springs } from '../utils/motion';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { GraphLegend } from './GraphLegend';
import './NeighbourhoodGraph.css';

/* ════════════════════════════════════════════════════
   Types
   ════════════════════════════════════════════════════ */

interface Props {
  items: Item[];
  centerEntity: EntityRef;
  onSelectItem: (item: Item) => void;
  maxVisible?: number;
}

interface GraphNode {
  key: string;
  label: string;
  kind: 'center' | 'tech' | 'repo';
  entityId?: number;
  repoSlug?: string;
}

interface GraphEdge {
  id: string;
  from: string;
  to: string;
  item: Item;
}

interface LayoutNode extends GraphNode {
  x: number;
  y: number;
  r: number;
}

interface LayoutEdge extends GraphEdge {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  midX: number;
  midY: number;
}

type ViewMode = 'graph' | 'table';

/* ════════════════════════════════════════════════════
   Constants
   ════════════════════════════════════════════════════ */

const SVG_VIEWBOX_SIZE = 600;
const CENTER = SVG_VIEWBOX_SIZE / 2;
const CENTER_RADIUS = 32;
const NODE_RADIUS = 24;
const HIT_RADIUS = 22; // meets 44px minimum at typical viewbox→screen ratios
const INNER_RING_RADIUS = 160;
const OUTER_RING_RADIUS = 250;

const VERDICT_COLORS: Record<Verdict, string> = {
  supported: 'var(--verdict-supported)',
  unsupported: 'var(--verdict-unsupported)',
  contradicted: 'var(--verdict-contradicted)',
  unverifiable: 'var(--verdict-unverifiable)',
  undocumented: 'var(--verdict-undocumented)',
};

const CROSS_FADE = { duration: 0.15 };

/* ════════════════════════════════════════════════════
   Helpers: build graph model from items
   ════════════════════════════════════════════════════ */

function buildGraph(
  items: Item[],
  center: EntityRef,
  limit: number,
): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const centerKey = `entity-${center.id}`;
  const nodesMap = new Map<string, GraphNode>();
  const edges: GraphEdge[] = [];

  nodesMap.set(centerKey, {
    key: centerKey,
    label: center.name,
    kind: 'center',
    entityId: center.id,
  });

  // Sort items deterministically: by relation, then by object name, then by id
  const sorted = [...items].sort((a, b) => {
    const relCmp = a.relation.localeCompare(b.relation);
    if (relCmp !== 0) return relCmp;
    const nameCmp = a.object.name.localeCompare(b.object.name);
    if (nameCmp !== 0) return nameCmp;
    return a.id.localeCompare(b.id);
  });

  for (const item of sorted) {
    // The object side of the edge
    const objKey = `entity-${item.object.id}`;
    if (!nodesMap.has(objKey)) {
      nodesMap.set(objKey, {
        key: objKey,
        label: item.object.name,
        kind: 'tech',
        entityId: item.object.id,
      });
    }

    // Repo node
    const repoKey = `repo-${item.repo}`;
    if (!nodesMap.has(repoKey)) {
      nodesMap.set(repoKey, {
        key: repoKey,
        label: repoSlug(item.repo),
        kind: 'repo',
        repoSlug: item.repo,
      });
    }

    edges.push({
      id: item.id,
      from: centerKey,
      to: objKey,
      item,
    });
  }

  // Collect non-center nodes; cap at limit
  const allNodes = Array.from(nodesMap.values());
  const centerNode = allNodes.find((n) => n.kind === 'center')!;
  const others = allNodes.filter((n) => n.kind !== 'center').slice(0, limit);

  // Filter edges to only include nodes that survived the cap
  const keptKeys = new Set([centerNode.key, ...others.map((n) => n.key)]);
  const keptEdges = edges.filter((e) => keptKeys.has(e.from) && keptKeys.has(e.to));

  return { nodes: [centerNode, ...others], edges: keptEdges };
}

function repoSlug(repo: string): string {
  const parts = repo.split('/');
  return parts.length > 1 ? parts[parts.length - 1] : repo;
}

/* ════════════════════════════════════════════════════
   Helpers: deterministic radial layout
   ════════════════════════════════════════════════════ */

function computeLayout(
  nodes: GraphNode[],
  edges: GraphEdge[],
): { layoutNodes: LayoutNode[]; layoutEdges: LayoutEdge[] } {
  const posMap = new Map<string, { x: number; y: number; r: number }>();

  const centerNode = nodes.find((n) => n.kind === 'center');
  if (!centerNode) {
    return { layoutNodes: [], layoutEdges: [] };
  }

  posMap.set(centerNode.key, { x: CENTER, y: CENTER, r: CENTER_RADIUS });

  // Separate inner ring (directly connected tech) and outer ring (repos)
  const techNodes = nodes.filter((n) => n.kind === 'tech');
  const repoNodes = nodes.filter((n) => n.kind === 'repo');

  // Place tech nodes on inner ring
  placeOnRing(techNodes, INNER_RING_RADIUS, posMap);

  // Place repo nodes on outer ring
  placeOnRing(repoNodes, OUTER_RING_RADIUS, posMap);

  const layoutNodes: LayoutNode[] = nodes.map((n) => {
    const pos = posMap.get(n.key) ?? { x: CENTER, y: CENTER, r: NODE_RADIUS };
    return { ...n, ...pos };
  });

  const layoutEdges: LayoutEdge[] = edges.map((e) => {
    const fromPos = posMap.get(e.from) ?? { x: CENTER, y: CENTER, r: CENTER_RADIUS };
    const toPos = posMap.get(e.to) ?? { x: CENTER, y: CENTER, r: NODE_RADIUS };
    return {
      ...e,
      fromX: fromPos.x,
      fromY: fromPos.y,
      toX: toPos.x,
      toY: toPos.y,
      midX: (fromPos.x + toPos.x) / 2,
      midY: (fromPos.y + toPos.y) / 2,
    };
  });

  return { layoutNodes, layoutEdges };
}

function placeOnRing(
  nodes: GraphNode[],
  ringRadius: number,
  posMap: Map<string, { x: number; y: number; r: number }>,
) {
  const count = nodes.length;
  if (count === 0) return;

  // Start from top (-PI/2) and distribute evenly
  const angleStep = (2 * Math.PI) / count;
  const startAngle = -Math.PI / 2;

  for (let i = 0; i < count; i++) {
    const angle = startAngle + i * angleStep;
    posMap.set(nodes[i].key, {
      x: CENTER + ringRadius * Math.cos(angle),
      y: CENTER + ringRadius * Math.sin(angle),
      r: NODE_RADIUS,
    });
  }
}

/* ════════════════════════════════════════════════════
   Helpers: truncate label for SVG text
   ════════════════════════════════════════════════════ */

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return text.slice(0, maxChars - 1) + '…';
}

/* ════════════════════════════════════════════════════
   Helpers: SVG verdict marks on edges
   ════════════════════════════════════════════════════ */

function EdgeVerdictMark({ verdict, x, y }: { verdict: Verdict; x: number; y: number }) {
  const color = VERDICT_COLORS[verdict];
  const s = 8;
  const half = s / 2;

  if (verdict === 'supported') {
    return <circle cx={x} cy={y} r={half - 0.5} fill={color} />;
  }
  if (verdict === 'unsupported') {
    return (
      <circle cx={x} cy={y} r={half - 1} fill="none" stroke={color} strokeWidth={1.5} />
    );
  }
  if (verdict === 'contradicted') {
    return (
      <polygon
        points={`${x},${y - half} ${x + half},${y} ${x},${y + half} ${x - half},${y}`}
        fill={color}
      />
    );
  }
  if (verdict === 'unverifiable') {
    return (
      <circle
        cx={x}
        cy={y}
        r={half - 1}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeDasharray="2 1.5"
      />
    );
  }
  // undocumented
  const inset = 1;
  return (
    <rect
      x={x - half + inset}
      y={y - half + inset}
      width={s - inset * 2}
      height={s - inset * 2}
      rx={1}
      fill={color}
    />
  );
}

/* ════════════════════════════════════════════════════
   Helpers: edge accessibility label
   ════════════════════════════════════════════════════ */

function edgeAriaLabel(item: Item, centerName: string): string {
  const rel = RELATION_LABELS[item.relation];
  const kind = item.kind === 'fact' ? 'Fact' : 'Claim';
  const verdict = VERDICT_LABELS[item.verdict];
  return `${centerName} ${rel} ${item.object.name}. ${kind}. ${verdict}.`;
}

/* ════════════════════════════════════════════════════
   Sub-components
   ════════════════════════════════════════════════════ */

function NodeCircle({ node }: { node: LayoutNode }) {
  const isCenter = node.kind === 'center';
  const className = isCenter
    ? 'ng-node-circle ng-node-circle--center'
    : node.kind === 'repo'
      ? 'ng-node-circle ng-node-circle--repo'
      : 'ng-node-circle ng-node-circle--tech';

  return <circle cx={0} cy={0} r={node.r} className={className} />;
}

/* ════════════════════════════════════════════════════
   Table view
   ════════════════════════════════════════════════════ */

function TableView({
  items,
  centerName,
  onSelectItem,
}: {
  items: Item[];
  centerName: string;
  onSelectItem: (item: Item) => void;
}) {
  return (
    <div className="ng-table-wrap">
      <table className="ng-table">
        <thead>
          <tr>
            <th>Relation</th>
            <th>Object</th>
            <th>Repo</th>
            <th>Kind</th>
            <th>Verdict</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr
              key={item.id}
              className="ng-table__row"
              tabIndex={0}
              role="button"
              onClick={() => onSelectItem(item)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectItem(item);
                }
              }}
              aria-label={edgeAriaLabel(item, centerName)}
            >
              <td>{RELATION_LABELS[item.relation]}</td>
              <td>{item.object.name}</td>
              <td>{repoSlug(item.repo)}</td>
              <td>
                <span className="ng-table__kind">{item.kind}</span>
              </td>
              <td>
                <span className="ng-table__verdict-cell">
                  <EdgeVerdictMarkInline verdict={item.verdict} />
                  {VERDICT_LABELS[item.verdict]}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EdgeVerdictMarkInline({ verdict }: { verdict: Verdict }) {
  const color = VERDICT_COLORS[verdict];
  const s = 10;
  const half = s / 2;

  if (verdict === 'supported') {
    return (
      <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true" style={{ flexShrink: 0 }}>
        <circle cx={half} cy={half} r={half - 1} fill={color} />
      </svg>
    );
  }
  if (verdict === 'unsupported') {
    return (
      <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true" style={{ flexShrink: 0 }}>
        <circle cx={half} cy={half} r={half - 2} fill="none" stroke={color} strokeWidth={1.5} />
      </svg>
    );
  }
  if (verdict === 'contradicted') {
    return (
      <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true" style={{ flexShrink: 0 }}>
        <polygon
          points={`${half},1 ${s - 1},${half} ${half},${s - 1} 1,${half}`}
          fill={color}
        />
      </svg>
    );
  }
  if (verdict === 'unverifiable') {
    return (
      <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true" style={{ flexShrink: 0 }}>
        <circle
          cx={half}
          cy={half}
          r={half - 2}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          strokeDasharray="2 1.5"
        />
      </svg>
    );
  }
  const inset = 1.5;
  return (
    <svg width={s} height={s} viewBox={`0 0 ${s} ${s}`} aria-hidden="true" style={{ flexShrink: 0 }}>
      <rect
        x={inset}
        y={inset}
        width={s - inset * 2}
        height={s - inset * 2}
        rx={1}
        fill={color}
      />
    </svg>
  );
}

/* ════════════════════════════════════════════════════
   Main component
   ════════════════════════════════════════════════════ */

export function NeighbourhoodGraph({
  items,
  centerEntity,
  onSelectItem,
  maxVisible = 40,
}: Props) {
  const reduced = useReducedMotion();
  const [viewMode, setViewMode] = useState<ViewMode>('graph');
  const [expanded, setExpanded] = useState(false);
  const [focusCenter, setFocusCenter] = useState<EntityRef>(centerEntity);
  const [edgesVisible, setEdgesVisible] = useState(true);
  const [focusedNodeIndex, setFocusedNodeIndex] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);

  // Reset center when prop changes
  useEffect(() => {
    setFocusCenter(centerEntity);
  }, [centerEntity]);

  const limit = expanded ? Infinity : maxVisible;
  const totalNeighbours = items.length;
  const canExpand = totalNeighbours > maxVisible && !expanded;

  // Build and layout graph
  const { nodes, edges } = useMemo(
    () => buildGraph(items, focusCenter, limit),
    [items, focusCenter, limit],
  );

  const { layoutNodes, layoutEdges } = useMemo(
    () => computeLayout(nodes, edges),
    [nodes, edges],
  );

  // Keyboard navigation among nodes
  const handleGraphKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (layoutNodes.length === 0) return;

      let nextIndex = focusedNodeIndex;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        nextIndex = (focusedNodeIndex + 1) % layoutNodes.length;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        nextIndex = (focusedNodeIndex - 1 + layoutNodes.length) % layoutNodes.length;
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const node = layoutNodes[focusedNodeIndex];
        if (node.kind === 'tech' && node.entityId !== undefined) {
          handleNodeClick(node);
        } else {
          // For edges connected to this node, select the first item
          const edge = layoutEdges.find(
            (ed) => ed.from === node.key || ed.to === node.key,
          );
          if (edge) {
            onSelectItem(edge.item);
          }
        }
        return;
      } else {
        return;
      }

      setFocusedNodeIndex(nextIndex);
      // Focus the node element
      const nodeEl = svgRef.current?.querySelector(
        `[data-node-index="${nextIndex}"]`,
      ) as SVGElement | null;
      nodeEl?.focus();
    },
    [focusedNodeIndex, layoutNodes, layoutEdges, onSelectItem],
  );

  const handleNodeClick = useCallback(
    (node: LayoutNode) => {
      if (node.kind === 'center') return;

      if (node.kind === 'tech' && node.entityId !== undefined) {
        // Switch center focus
        setEdgesVisible(false);
        setFocusCenter({
          id: node.entityId,
          name: node.label,
          type: 'package', // We preserve the entity type from items if available
        });
        setFocusedNodeIndex(0);
      } else {
        // For repo nodes, select the first related item
        const edge = layoutEdges.find(
          (ed) => ed.from === node.key || ed.to === node.key,
        );
        if (edge) {
          onSelectItem(edge.item);
        }
      }
    },
    [layoutEdges, onSelectItem],
  );

  // Show edges after nodes have animated in
  const handleNodesLanded = useCallback(() => {
    setEdgesVisible(true);
  }, []);

  // Spring config
  const nodeTransition = reduced
    ? CROSS_FADE
    : { type: 'spring' as const, ...springs.gentle };

  const edgeTransition = reduced
    ? CROSS_FADE
    : { type: 'spring' as const, ...springs.smooth };

  if (items.length === 0) {
    return (
      <div className="neighbourhood-graph">
        <div className="ng-empty">No relationships found for this technology.</div>
      </div>
    );
  }

  return (
    <div className="neighbourhood-graph">
      {/* Toolbar */}
      <div className="ng-toolbar">
        <div className="ng-view-toggle" role="group" aria-label="View mode">
          <button
            className="ng-view-toggle__btn"
            aria-pressed={viewMode === 'graph'}
            onClick={() => setViewMode('graph')}
          >
            Graph
          </button>
          <button
            className="ng-view-toggle__btn"
            aria-pressed={viewMode === 'table'}
            onClick={() => setViewMode('table')}
          >
            Table
          </button>
        </div>
        {canExpand && (
          <button
            className="ng-show-more"
            onClick={() => setExpanded(true)}
            aria-label={`Show all ${totalNeighbours} connections (${maxVisible} shown)`}
          >
            Show all {totalNeighbours} connections
          </button>
        )}
        {expanded && totalNeighbours > maxVisible && (
          <button
            className="ng-show-more"
            onClick={() => setExpanded(false)}
          >
            Show fewer
          </button>
        )}
      </div>

      {/* Graph view */}
      {viewMode === 'graph' && (
        <div className="ng-canvas-wrap">
          <svg
            ref={svgRef}
            className="ng-canvas"
            viewBox={`0 0 ${SVG_VIEWBOX_SIZE} ${SVG_VIEWBOX_SIZE}`}
            role="img"
            aria-label={`Neighbourhood graph centered on ${focusCenter.name}`}
            onKeyDown={handleGraphKeyDown}
          >
            {/* Edges */}
            <g aria-hidden="true">
              <AnimatePresence>
                {edgesVisible &&
                  layoutEdges.map((edge) => (
                    <motion.line
                      key={edge.id}
                      x1={edge.fromX}
                      y1={edge.fromY}
                      x2={edge.toX}
                      y2={edge.toY}
                      className={
                        edge.item.kind === 'claim'
                          ? 'ng-edge ng-edge--claim'
                          : 'ng-edge ng-edge--fact'
                      }
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={edgeTransition}
                    />
                  ))}
              </AnimatePresence>
            </g>

            {/* Verdict marks on edges */}
            <g aria-hidden="true">
              <AnimatePresence>
                {edgesVisible &&
                  layoutEdges.map((edge) => (
                    <motion.g
                      key={`mark-${edge.id}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={edgeTransition}
                    >
                      <EdgeVerdictMark
                        verdict={edge.item.verdict}
                        x={edge.midX}
                        y={edge.midY}
                      />
                    </motion.g>
                  ))}
              </AnimatePresence>
            </g>

            {/* Accessible edge descriptions (screen-reader only) */}
            {layoutEdges.map((edge) => (
              <text
                key={`sr-${edge.id}`}
                role="listitem"
                aria-label={edgeAriaLabel(edge.item, focusCenter.name)}
                x={-9999}
                y={-9999}
                fontSize={0}
              >
                {edgeAriaLabel(edge.item, focusCenter.name)}
              </text>
            ))}

            {/* Nodes */}
            <AnimatePresence onExitComplete={handleNodesLanded}>
              {layoutNodes.map((node, index) => {
                const isCenter = node.kind === 'center';
                const labelMaxChars = isCenter ? 12 : 8;

                return (
                  <motion.g
                    key={node.key}
                    initial={
                      reduced
                        ? { opacity: 0, x: node.x, y: node.y }
                        : { opacity: 0, x: node.x, y: node.y, scale: 0.85 }
                    }
                    animate={
                      reduced
                        ? { opacity: 1, x: node.x, y: node.y }
                        : { opacity: 1, x: node.x, y: node.y, scale: 1 }
                    }
                    exit={
                      reduced
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.85 }
                    }
                    transition={nodeTransition}
                    onAnimationComplete={
                      index === layoutNodes.length - 1
                        ? handleNodesLanded
                        : undefined
                    }
                    className="ng-node-hit"
                    data-node-index={index}
                    tabIndex={0}
                    role="button"
                    aria-label={`${node.label}${isCenter ? ' (center)' : ''}, ${node.kind}`}
                    onClick={() => handleNodeClick(node)}
                    onFocus={() => setFocusedNodeIndex(index)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleNodeClick(node);
                      }
                    }}
                    style={{ cursor: isCenter ? 'default' : 'pointer' }}
                  >
                    {/* Invisible hit target for accessibility (44x44) */}
                    <circle
                      cx={0}
                      cy={0}
                      r={HIT_RADIUS}
                      fill="transparent"
                      stroke="none"
                    />
                    {/* Focus ring */}
                    <circle
                      cx={0}
                      cy={0}
                      r={node.r + 3}
                      className="ng-node-ring"
                    />
                    {/* Visual node */}
                    <NodeCircle node={node} />
                    {/* Label */}
                    <text
                      className={
                        isCenter
                          ? 'ng-node-label ng-node-label--center'
                          : 'ng-node-label'
                      }
                      x={0}
                      y={isCenter ? 0 : node.r + 14}
                    >
                      {truncateLabel(node.label, labelMaxChars)}
                    </text>
                  </motion.g>
                );
              })}
            </AnimatePresence>
          </svg>
        </div>
      )}

      {/* Table view */}
      {viewMode === 'table' && (
        <TableView
          items={expanded ? items : items.slice(0, maxVisible)}
          centerName={focusCenter.name}
          onSelectItem={onSelectItem}
        />
      )}

      {/* Legend */}
      <GraphLegend />
    </div>
  );
}
