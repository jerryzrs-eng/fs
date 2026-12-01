import vm from 'node:vm'
import { readFileSync } from 'node:fs'
const context = vm.createContext({})
vm.runInContext(readFileSync(new URL('./engine.js', import.meta.url), 'utf8'), context)
export const { Frontier: F, Raids: R } = context
