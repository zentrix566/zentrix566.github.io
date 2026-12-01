// 全马目标建议跑量：按目标完赛时间，用本人 8 场全马「赛前 3 月月均跑量 vs 完赛时间」回归反推（2026-11 整理）。
// 回归式：完赛时间(分) ≈ intercept − slope × 月均公里数，相关系数 r ≈ -0.83；换目标只需改 targetMinutes。
export const marathonTarget = {
  targetMinutes: 270, // 目标完赛时间：4 小时 30 分
  regressions: {
    plain: { intercept: 331, slope: 0.40 }, // 仅跑步口径
    all: { intercept: 349, slope: 0.45 } // 含越野口径
  },
  safeMonthly: [150, 160], // 稳妥月均区间（纯路跑口径）
  peakMonthly: 180, // 峰值月跑量下限
  longRunKm: 28 // 长距离课单次公里数下限
}
