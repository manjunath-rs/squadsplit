export interface SplitMemberDraft {
  memberId: string
  displayName: string
  included: boolean
  exactRupees: number
  percentage: number
  shares: number
}

export function useSplitCalculator() {
  /**
   * Computes integer paise `amountOwed` per included participant for live UI preview
   * and final API submission.
   */
  function computeMemberSplits(
    totalPaise: number,
    splitType: 'equal' | 'exact' | 'percentage' | 'shares',
    drafts: SplitMemberDraft[],
  ) {
    const active = drafts.filter((d) => d.included)
    if (totalPaise <= 0 || active.length === 0) {
      return []
    }

    if (splitType === 'equal') {
      const count = active.length
      const base = Math.floor(totalPaise / count)
      const rem = totalPaise - base * count

      return active.map((d, idx) => ({
        memberId: d.memberId,
        amountOwed: base + (idx < rem ? 1 : 0),
        splitValue: 1,
      }))
    }

    if (splitType === 'exact') {
      return active.map((d) => {
        const paise = Math.max(0, Math.round((Number(d.exactRupees) || 0) * 100))
        return {
          memberId: d.memberId,
          amountOwed: paise,
          splitValue: Number(d.exactRupees) || 0,
        }
      })
    }

    // Percentage or Shares
    const weights = active.map((d) =>
      Math.max(0, Number(splitType === 'percentage' ? d.percentage : d.shares) || 0),
    )
    const totalWeight = weights.reduce((acc, w) => acc + w, 0)

    if (totalWeight <= 0) {
      return active.map((d) => ({
        memberId: d.memberId,
        amountOwed: 0,
        splitValue: 0,
      }))
    }

    const raw = weights.map((w) => (totalPaise * w) / totalWeight)
    const floored = raw.map((v) => Math.floor(v))
    const rem = totalPaise - floored.reduce((acc, v) => acc + v, 0)

    const order = raw
      .map((v, idx) => ({ idx, frac: v - Math.floor(v) }))
      .sort((a, b) => b.frac - a.frac)

    for (let i = 0; i < rem; i++) {
      const target = order[i % order.length]
      if (target) {
        floored[target.idx] = (floored[target.idx] || 0) + 1
      }
    }

    return active.map((d, idx) => ({
      memberId: d.memberId,
      amountOwed: floored[idx] || 0,
      splitValue: weights[idx] || 0,
    }))
  }

  return {
    computeMemberSplits,
  }
}
