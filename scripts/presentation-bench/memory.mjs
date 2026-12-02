// Linux reports proportional resident pages; Windows reports working set separately.
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'

export async function browserMemory(root) {
  if (process.platform === 'win32') {
    const script = 'Get-CimInstance Win32_Process | Select ProcessId,ParentProcessId,WorkingSetSize | ConvertTo-Json -Compress'
    const rows = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8' }))
    const owned = descendants(root, rows.map(r => [r.ProcessId, r.ParentProcessId]))
    return { workingSetMiB: Math.round(rows.filter(r => owned.has(r.ProcessId)).reduce((s, r) => s + Number(r.WorkingSetSize), 0) / 1048576) }
  }
  if (process.platform !== 'linux') return {}
  const rows = execFileSync('ps', ['-eo', 'pid=,ppid='], {encoding:'utf8'}).trim().split('\n').map(r => r.trim().split(/\s+/).map(Number))
  let kib = 0, privateKib = 0, measured = 0
  for (const pid of descendants(root, rows)) {
    try {
      const text = await readFile('/proc/' + pid + '/smaps_rollup', 'utf8')
      kib += Number(/^Pss:\s+(\d+)/m.exec(text)[1])
      privateKib += [...text.matchAll(/^Private_(?:Clean|Dirty):\s+(\d+)/gm)].reduce((s, m) => s + Number(m[1]), 0)
      measured++
    } catch (e) { if (!['ENOENT','ESRCH','EACCES'].includes(e.code)) throw e }
  }
  return { pssMiB: measured ? Math.round(kib / 1024) : null, privateMiB: measured ? Math.round(privateKib / 1024) : null, measured }
}
function descendants(root, pairs) {
  const owned = new Set([root])
  for (const pid of owned) for (const [child, parent] of pairs) if (parent === pid) owned.add(child)
  return owned
}
