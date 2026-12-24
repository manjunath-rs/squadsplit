import type { OutingRecord } from '../models/outing.model.js'
import type {
  OutingBalancesResult,
  SettlementRecord,
} from '../models/settlement.model.js'

export function renderBalances(result: OutingBalancesResult) {
  return result
}

export function renderSettlement(
  settlement: SettlementRecord | undefined,
  outingStatus?: OutingRecord['status'],
) {
  return {
    settlement,
    outingStatus,
  }
}
