import { NextResponse } from 'next/server'
import fs from 'fs/promises'
import path from 'path'
import os from 'os'

export const dynamic = 'force-dynamic'

export async function GET() {
  const codexDir = path.join(os.homedir(), '.codex')
  const configPath = path.join(codexDir, 'config.toml')
  const versionPath = path.join(codexDir, 'version.json')

  // Read raw TOML config
  let config_raw: string | null = null
  try {
    config_raw = await fs.readFile(configPath, 'utf-8')
  } catch {
    config_raw = null
  }

  // Read version.json if it exists
  let version_info: object | null = null
  try {
    const raw = await fs.readFile(versionPath, 'utf-8')
    version_info = JSON.parse(raw)
  } catch {
    version_info = null
  }

  // Extract MCP server names from TOML section headers like [mcp_servers.my_server]
  const mcp_servers: string[] = []
  if (config_raw) {
    const mcpRegex = /^\[mcp_servers\.([^\]]+)\]/gm
    let match
    while ((match = mcpRegex.exec(config_raw)) !== null) {
      mcp_servers.push(match[1])
    }
  }

  return NextResponse.json({ config_raw, version_info, mcp_servers })
}
