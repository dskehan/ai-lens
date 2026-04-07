export type ToolCategory =
  | 'file-io'
  | 'shell'
  | 'agent'
  | 'web'
  | 'planning'
  | 'mcp'
  | 'other'

export const TOOL_CATEGORIES: Record<string, ToolCategory> = {
  exec_command:     'shell',
  shell_command:    'shell',
  write_stdin:      'shell',

  apply_patch:      'file-io',
  view_image:       'file-io',

  resume_agent:     'agent',
  wait_agent:       'agent',

  update_plan:      'planning',

  list_mcp_resources:          'mcp',
  list_mcp_resource_templates: 'mcp',
}

export const CATEGORY_COLORS: Record<ToolCategory, string> = {
  'file-io':  '#60a5fa',
  'shell':    '#d97706',
  'agent':    '#a78bfa',
  'web':      '#22c55e',
  'planning': '#fbbf24',
  'mcp':      '#34d399',
  'other':    '#6b7280',
}

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  'file-io':  'File I/O',
  'shell':    'Shell',
  'agent':    'Agents',
  'web':      'Web',
  'planning': 'Planning',
  'mcp':      'MCP',
  'other':    'Other',
}

export const TOOL_ICONS: Record<ToolCategory, string> = {
  'file-io':  '📄',
  'shell':    '⚡',
  'agent':    '🤖',
  'web':      '🌐',
  'planning': '📋',
  'mcp':      '🔌',
  'other':    '🔧',
}

export function categorizeTool(name: string): ToolCategory {
  if (name.startsWith('mcp__')) return 'mcp'
  return TOOL_CATEGORIES[name] ?? 'other'
}

export function isMcpTool(name: string): boolean {
  return name.startsWith('mcp__')
}

export function parseMcpTool(name: string): { server: string; tool: string } | null {
  if (!name.startsWith('mcp__')) return null
  const parts = name.split('__')
  if (parts.length < 3) return null
  return {
    server: parts[1],
    tool:   parts.slice(2).join('__'),
  }
}

export function toolDisplayName(name: string): string {
  const mcp = parseMcpTool(name)
  if (mcp) return `${mcp.server} · ${mcp.tool}`
  return name
}
