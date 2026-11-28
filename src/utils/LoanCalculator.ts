// src/utils/LoanCalculator.ts

// ★ 財務精度保護：防止浮點數運算誤差
const roundMoney = (val: number) => Math.round(((val || 0) + Number.EPSILON) * 100) / 100;

export const OCBC_EFFECTIVE_DATE = "2026-06-01";
export const OCBC_MAX_COMMISSION = 35.0;

// ============================================================================
// ★ OCBC Bank (Hong Kong) Limited — Effective 01 Jun 2026 (Max Commission: 35%)
// 陣列順序：[24個月, 36個月, 48個月, 60個月]（三保為 24/36/48；翻按為 24/36）
// ============================================================================

// 1. 新車 HP (全保)
export const OCBC_NEW_HP: Record<string, number[]> = {
    "3.25": [9.5,  9.5,  9.0,  8.5],
    "3.50": [15.5, 15.5, 15.0, 14.0],
    "3.75": [20.5, 20.5, 20.0, 19.0],
    "4.00": [25.5, 25.0, 24.0, 23.0],
    "4.25": [29.5, 29.0, 28.0, 27.0],
    "4.50": [33.0, 32.5, 31.5, 30.5],
    "4.75": [35.0, 35.0, 34.5, 33.5],
    "5.00": [35.0, 35.0, 35.0, 35.0],
};

// 2. 舊車 HP (全保)
export const OCBC_USED_HP: Record<string, number[]> = {
    "3.50": [8.0,  8.0,  7.5,  7.0],
    "3.75": [14.0, 13.5, 13.0, 12.5],
    "4.00": [19.0, 18.5, 18.0, 17.0],
    "4.25": [23.5, 23.0, 22.0, 21.0],
    "4.50": [27.0, 26.5, 25.5, 24.5],
    "4.75": [30.5, 30.0, 29.0, 28.0],
    "5.00": [34.0, 33.0, 32.0, 30.5],
    "5.25": [35.0, 35.0, 34.5, 33.5],
    "5.50": [35.0, 35.0, 35.0, 35.0],
};

// 3. 三保 HP ($80,000 - $150,000, 24/36/48期)
export const OCBC_TP_HP: Record<string, number[]> = {
    "4.75": [3.5,  3.5,  3.0],
    "5.00": [8.0,  7.5,  7.0],
    "5.25": [12.0, 11.5, 10.5],
    "5.50": [15.5, 15.0, 14.0],
    "5.75": [19.0, 18.0, 17.0],
    "6.00": [22.0, 21.0, 20.0],
    "6.25": [24.5, 23.5, 22.5],
    "6.50": [27.5, 26.0, 24.5],
    "6.75": [29.5, 28.5, 27.0],
    "7.00": [32.0, 30.5, 29.0],
    "7.25": [34.0, 32.5, 31.0],
    "7.50": [35.0, 34.5, 32.5],
    "7.75": [35.0, 35.0, 34.5],
};

// 4. 新車 Lease (全保, 預繳 3/4/5/6 期)
export const OCBC_NEW_LEASE: Record<string, number[]> = {
    "2.50": [10.0, 8.0,  7.0,  6.0],
    "2.75": [18.0, 16.0, 14.5, 13.5],
    "3.00": [24.5, 22.5, 21.0, 19.5],
    "3.25": [30.0, 28.0, 26.5, 25.0],
    "3.50": [34.5, 32.5, 31.0, 29.5],
    "3.75": [35.0, 35.0, 35.0, 33.5],
    "4.00": [35.0, 35.0, 35.0, 35.0],
};

// 5. 舊車 Lease (全保, 預繳 3/4/5/6 期)
export const OCBC_USED_LEASE: Record<string, number[]> = {
    "2.75": [11.0, 8.5,  7.5,  6.0],
    "3.00": [18.0, 15.5, 14.0, 13.0],
    "3.25": [24.0, 21.5, 20.0, 19.0],
    "3.50": [29.0, 26.5, 25.0, 24.0],
    "3.75": [33.5, 31.0, 29.5, 28.0],
    "4.00": [35.0, 35.0, 33.5, 32.0],
    "4.25": [35.0, 35.0, 35.0, 35.0],
};

// 6. 三保 Lease ($80,000 - $150,000, 24/36/48期)
export const OCBC_TP_LEASE: Record<string, number[]> = {
    "3.75": [7.0,  5.0,  3.0],
    "4.00": [12.5, 10.0, 8.5],
    "4.25": [17.5, 15.0, 13.0],
    "4.50": [21.5, 19.0, 17.0],
    "4.75": [25.5, 22.5, 21.0],
    "5.00": [28.5, 26.0, 24.0],
    "5.25": [31.5, 29.0, 27.0],
    "5.50": [34.5, 32.0, 30.0],
    "5.75": [35.0, 34.5, 32.5],
    "6.00": [35.0, 35.0, 34.5],
};

// 7. 新車 HP (加擔保人 Add Guarantor)
export const OCBC_NEW_HP_GUARANTOR: Record<string, number[]> = {
    "3.75": [7.0,  7.0,  6.5,  6.0],
    "4.00": [12.5, 12.5, 11.5, 11.0],
    "4.25": [17.0, 17.0, 16.0, 15.0],
    "4.50": [21.5, 21.0, 20.0, 19.0],
    "4.75": [25.0, 24.5, 23.5, 22.5],
    "5.00": [28.5, 28.0, 27.0, 25.5],
};

// 8. 舊車 HP (加擔保人 Add Guarantor)
export const OCBC_USED_HP_GUARANTOR: Record<string, number[]> = {
    "4.00": [6.0,  6.0,  5.5,  4.5],
    "4.25": [11.0, 11.0, 10.0, 9.5],
    "4.50": [15.5, 15.5, 14.5, 13.5],
    "4.75": [19.5, 19.0, 18.5, 17.0],
    "5.00": [23.5, 22.5, 21.5, 20.5],
    "5.25": [26.5, 26.0, 25.0, 23.5],
    "5.50": [29.5, 29.0, 27.5, 26.5],
};

// 9. 三保 HP (加擔保人 Add Guarantor, 24/36/48期)
export const OCBC_TP_HP_GUARANTOR: Record<string, number[]> = {
    "5.50": [6.5,  6.0,  5.0],
    "5.75": [10.0, 9.5,  8.5],
    "6.00": [13.5, 12.5, 11.5],
    "6.25": [16.5, 15.5, 14.5],
    "6.50": [19.5, 18.5, 17.0],
    "6.75": [22.0, 21.0, 19.5],
    "7.00": [24.5, 23.0, 21.5],
    "7.25": [26.5, 25.5, 24.0],
    "7.50": [29.0, 27.5, 26.0],
    "7.75": [31.0, 29.5, 27.5],
};

// 10. 新車 Lease (加擔保人 Add Guarantor)
export const OCBC_NEW_LEASE_GUARANTOR: Record<string, number[]> = {
    "3.00": [11.5, 9.0,  7.5,  6.5],
    "3.25": [17.5, 15.5, 14.0, 13.0],
    "3.50": [23.0, 21.0, 19.5, 18.0],
    "3.75": [28.0, 25.5, 24.0, 23.0],
    "4.00": [32.0, 30.0, 28.0, 27.0],
};

// 11. 舊車 Lease (加擔保人 Add Guarantor)
export const OCBC_USED_LEASE_GUARANTOR: Record<string, number[]> = {
    "3.25": [11.5, 9.5,  8.0,  7.0],
    "3.50": [17.5, 15.5, 13.5, 12.5],
    "3.75": [22.5, 20.5, 19.0, 17.5],
    "4.00": [27.0, 25.0, 23.0, 22.0],
    "4.25": [31.0, 29.0, 27.0, 25.5],
};

// 12. 三保 Lease (加擔保人 Add Guarantor, 24/36/48期)
export const OCBC_TP_LEASE_GUARANTOR: Record<string, number[]> = {
    "4.25": [8.0,  5.5,  4.0],
    "4.50": [13.0, 10.5, 8.5],
    "4.75": [17.0, 14.5, 12.5],
    "5.00": [21.0, 18.0, 16.5],
    "5.25": [24.0, 21.5, 19.5],
    "5.50": [27.5, 24.5, 22.5],
    "5.75": [30.0, 27.5, 25.5],
    "6.00": [33.0, 30.0, 28.0],
};

// 13. 舊 Van/CMV 翻按 HP (Refinance, 最低 $100,000, 24/36期)
export const OCBC_REFINANCE_HP: Record<string, number[]> = {
    "4.00": [12.5, 12.5],
    "4.50": [21.5, 21.0],
    "5.00": [28.5, 28.0],
    "5.50": [34.5, 33.5],
    "6.00": [35.0, 35.0],
};

// 14. 舊 Van/CMV 翻按 HP (加擔保人 Add Guarantor, 最低 $100,000, 24/36期)
export const OCBC_REFINANCE_HP_GUARANTOR: Record<string, number[]> = {
    "4.50": [10.0, 9.5],
    "5.00": [18.0, 17.5],
    "5.50": [25.0, 24.0],
    "6.00": [30.5, 29.5],
};

// ★ 打包供 SettingsManager 一鍵載入/還原
export const DEFAULT_OCBC_TABLES = {
    effectiveDate: OCBC_EFFECTIVE_DATE,
    maxCommission: OCBC_MAX_COMMISSION,
    OCBC_NEW_HP,
    OCBC_USED_HP,
    OCBC_TP_HP,
    OCBC_NEW_LEASE,
    OCBC_USED_LEASE,
    OCBC_TP_LEASE,
    OCBC_NEW_HP_GUARANTOR,
    OCBC_USED_HP_GUARANTOR,
    OCBC_TP_HP_GUARANTOR,
    OCBC_NEW_LEASE_GUARANTOR,
    OCBC_USED_LEASE_GUARANTOR,
    OCBC_TP_LEASE_GUARANTOR,
    OCBC_REFINANCE_HP,
    OCBC_REFINANCE_HP_GUARANTOR,
};

// Lease 預設預繳期數對照表 (24期=3, 36期=4, 48期=5, 60期=6)
export const getLeaseAdvanceMonths = (months: number) => {
    if (months <= 24) return 3;
    if (months === 36) return 4;
    if (months === 48) return 5;
    return 6;
};

// ★ 核心上會計算 (完全相容舊呼叫參數，並支援三保/擔保人/翻按)
export const calculateAutoLoan = (
    carPrice: number, 
    downPayment: number, 
    months: number, 
    flatInterestRate: number,
    _isDigitalAIP: boolean = false, // 2026-06 新表已統一封頂 35%，保留參數維持相容
    isUsedCar: boolean = false,
    financeType: 'HP' | 'Lease' = 'HP',
    customTables?: any,
    advanceInstallments?: number,
    options?: {
        isThirdParty?: boolean;
        hasGuarantor?: boolean;
        isRefinance?: boolean;
    }
) => {
    const isThirdParty = !!options?.isThirdParty;
    const hasGuarantor = !!options?.hasGuarantor;
    const isRefinance = !!options?.isRefinance;

    const principal = roundMoney(financeType === 'Lease' ? carPrice : (carPrice - downPayment));

    // 銀行金額與期數合規檢查
    if (isRefinance) {
        if (principal < 100000) return { error: "翻按規定：最低貸款本金不得少於 HK$100,000" };
        if (months > 36) return { error: "翻按規定：最長供款期數為 36 個月" };
    } else if (isThirdParty) {
        if (principal < 80000 || principal > 150000) return { error: "三保規定：貸款額須介乎 HK$80,000 至 HK$150,000" };
        if (months > 48) return { error: "三保規定：最長供款期數為 48 個月" };
    } else {
        if (principal < 80000) return { error: "銀行規定：最低貸款本金不得少於 HK$80,000" };
    }

    const years = months / 12;
    const totalInterest = roundMoney(principal * (flatInterestRate / 100) * years);
    const totalRepayment = roundMoney(principal + totalInterest);
    const monthlyInstallment = roundMoney(totalRepayment / months);

    // Lease 首期預繳 (若未指定則依銀行表自動對應 3/4/5/6 期)
    const effectiveAdvance = advanceInstallments ?? getLeaseAdvanceMonths(months);
    const requiredAdvancePayment = roundMoney(financeType === 'Lease' ? (monthlyInstallment * effectiveAdvance) : downPayment);

    // 決定使用的佣金表鍵名
    let tableKey = 'OCBC_NEW_HP';
    if (isRefinance) {
        tableKey = hasGuarantor ? 'OCBC_REFINANCE_HP_GUARANTOR' : 'OCBC_REFINANCE_HP';
    } else if (isThirdParty) {
        tableKey = financeType === 'Lease'
            ? (hasGuarantor ? 'OCBC_TP_LEASE_GUARANTOR' : 'OCBC_TP_LEASE')
            : (hasGuarantor ? 'OCBC_TP_HP_GUARANTOR' : 'OCBC_TP_HP');
    } else if (isUsedCar) {
        tableKey = financeType === 'Lease'
            ? (hasGuarantor ? 'OCBC_USED_LEASE_GUARANTOR' : 'OCBC_USED_LEASE')
            : (hasGuarantor ? 'OCBC_USED_HP_GUARANTOR' : 'OCBC_USED_HP');
    } else {
        tableKey = financeType === 'Lease'
            ? (hasGuarantor ? 'OCBC_NEW_LEASE_GUARANTOR' : 'OCBC_NEW_LEASE')
            : (hasGuarantor ? 'OCBC_NEW_HP_GUARANTOR' : 'OCBC_NEW_HP');
    }

    const activeTable: Record<string, number[]> = customTables?.[tableKey] || (DEFAULT_OCBC_TABLES as any)[tableKey] || {};
    const maxCap = Number(customTables?.maxCommission) || OCBC_MAX_COMMISSION;

    const rateStr = flatInterestRate.toFixed(2);
    const tableRow = activeTable[rateStr];

    let commissionRate = 0;
    if (tableRow) {
        let monthIndex = 0;
        if (months === 36) monthIndex = 1;
        if (months === 48) monthIndex = 2;
        if (months === 60) monthIndex = 3;
        commissionRate = Math.min(tableRow[monthIndex] ?? 0, maxCap);
    }

    const dealerCommission = roundMoney(totalInterest * (commissionRate / 100));

    return {
        loanAmount: Math.round(principal),
        totalInterest: Math.round(totalInterest),
        monthlyInstallment: Math.round(monthlyInstallment),
        requiredAdvancePayment: Math.round(requiredAdvancePayment),
        advanceMonths: effectiveAdvance,
        commissionRate,
        dealerCommission: Math.round(dealerCommission),
    };
};

// ★ 七十八法則 (Rule of 78) 提早贖會試算引擎
export const calculateRuleOf78Settlement = (
    totalInterest: number,
    monthlyInstallment: number,
    totalMonths: number,
    monthsPaid: number,
    penaltyFee: number = 0
) => {
    if (monthsPaid >= totalMonths) return { interestRebate: 0, remainingBalance: 0, settlementAmount: 0 };
    if (monthsPaid <= 0) monthsPaid = 1;

    const remainingMonths = totalMonths - monthsPaid;
    const rebateFactor = (remainingMonths * (remainingMonths + 1)) / (totalMonths * (totalMonths + 1));
    const rawInterestRebate = roundMoney(totalInterest * rebateFactor);
    const actualRebate = Math.max(0, roundMoney(rawInterestRebate - penaltyFee));
    const remainingBalance = roundMoney(monthlyInstallment * remainingMonths);
    const settlementAmount = roundMoney(remainingBalance - actualRebate);

    return {
        interestRebate: Math.round(actualRebate),
        remainingBalance: Math.round(remainingBalance),
        settlementAmount: Math.round(settlementAmount),
    };
};
