import { ethers } from "ethers";

// RPC provider
const provider = new ethers.JsonRpcProvider("https://rpc.scroll.io");

// Vault Address
const VAULT = "placeholder";

// Token 配置 (包含 LTV 和清算閾值)
const TOKEN_CONFIG = {
  USDC: {
    address: "0x06eFdBFf2a14a7c8E15944D1F4A48F9F95F663A4",
    ltv: 90,
    liquidationThreshold: 95,
    liquidationBonus: 1,
    decimals: 6,
  },
  weETH: {
    address: "0x01f0a31698C4d065659b9bdC21B3610292a1c506",
    ltv: 55,
    liquidationThreshold: 75,
    liquidationBonus: 3.5,
    decimals: 18,
  },
  SCR: {
    address: "0xd29687c813D741E2F938F4aC377128810E217b1b",
    ltv: 20,
    liquidationThreshold: 50,
    liquidationBonus: 5,
    decimals: 18,
  },
  LiquidETH: {
    address: "0xf0bb20865277aBd641a307eCe5Ee04E79073416C",
    ltv: 50,
    liquidationThreshold: 70,
    liquidationBonus: 5,
    decimals: 18,
  },
  LiquidBTC: {
    address: "0x5f46d540b6eD704C3c8789105F30E075AA900726",
    ltv: 50,
    liquidationThreshold: 70,
    liquidationBonus: 5,
    decimals: 8,
  },
  LiquidUSD: {
    address: "0x08c6F91e2B681FaF5e17227F2a44C307b3C1364C",
    ltv: 80,
    liquidationThreshold: 90,
    liquidationBonus: 2,
    decimals: 18,
  },
  EUSD: {
    address: "0x939778D83b46B456224A33Fb59630B11DEC56663",
    ltv: 80,
    liquidationThreshold: 90,
    liquidationBonus: 2,
    decimals: 18,
  },
  EBTC: {
    address: "0x657e8C867D8B37dCC18fA4Caead9C45EB088C642",
    ltv: 52,
    liquidationThreshold: 72,
    liquidationBonus: 5,
    decimals: 8,
  },
  WETH: {
    address: "0x5300000000000000000000000000000000000004",
    ltv: 55,
    liquidationThreshold: 75,
    liquidationBonus: 3.5,
    decimals: 18,
  },
  ETHFI: {
    address: "0x056A5FA5da84ceb7f93d36e545C5905607D8bD81",
    ltv: 20,
    liquidationThreshold: 50,
    liquidationBonus: 5,
    decimals: 18,
  },
  USDT: {
    address: "0xf55BEC9cafDbE8730f096Aa55dad6D22d44099Df",
    ltv: 90,
    liquidationThreshold: 95,
    liquidationBonus: 1,
    decimals: 6,
  },
  wHYPE: {
    address: "0xd83E3d560bA6F05094d9D8B3EB8aaEA571D1864E",
    ltv: 45,
    liquidationThreshold: 65,
    liquidationBonus: 4,
    decimals: 18,
  },
  beHype: {
    address: "0xA519AfBc91986c0e7501d7e34968FEE51CD901aC",
    ltv: 40,
    liquidationThreshold: 60,
    liquidationBonus: 5,
    decimals: 18,
  },
};

const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
];

// 安全閾值設定 (清算線的百分比)
const SAFETY_THRESHOLD = 50; // 50% 的清算閾值

async function getTokenBalance(symbol, config) {
  try {
    const token = new ethers.Contract(config.address, ERC20_ABI, provider);
    const balance = await token.balanceOf(VAULT);
    const formatted = ethers.formatUnits(balance, config.decimals);
    return {
      symbol,
      balance: formatted,
      balanceRaw: balance,
      ...config,
    };
  } catch (e) {
    console.log(`${symbol} 查詢失敗:`, e.message);
    return null;
  }
}

// CoinGecko API ID 映射
const COINGECKO_IDS = {
  USDC: "usd-coin",
  weETH: "wrapped-eeth",
  SCR: "scroll",
  LiquidETH: "ethereum",
  LiquidBTC: "bitcoin",
  LiquidUSD: "liquity-usd",
  EUSD: "electronic-usd",
  EBTC: "bitcoin",
  WETH: "weth",
  ETHFI: "ether-fi",
  USDT: "tether",
  wHYPE: "hyperliquid",
  beHype: "hyperliquid",
};

// 價格緩存避免重複請求
const priceCache = new Map();
const CACHE_DURATION = 60000; // 1 分鐘

async function getPriceInUSD(symbol) {
  // 檢查緩存
  const cached = priceCache.get(symbol);
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.price;
  }

  const coinId = COINGECKO_IDS[symbol];
  if (!coinId) {
    console.log(`⚠️  ${symbol} 沒有對應的 CoinGecko ID，使用預設價格`);
    return symbol === "USDC" ||
      symbol === "USDT" ||
      symbol === "LiquidUSD" ||
      symbol === "EUSD"
      ? 1
      : 0;
  }

  try {
    const response = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd`
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const price = data[coinId]?.usd || 0;

    // 緩存價格
    priceCache.set(symbol, { price, timestamp: Date.now() });

    return price;
  } catch (error) {
    console.log(`⚠️  ${symbol} 價格獲取失敗: ${error.message}，使用預設價格`);
    // 穩定幣回退價格
    return symbol === "USDC" ||
      symbol === "USDT" ||
      symbol === "LiquidUSD" ||
      symbol === "EUSD"
      ? 1
      : 0;
  }
}

async function main() {
  console.log("=".repeat(80));
  console.log(`🏦 Vault 健康度監控: ${VAULT}`);
  console.log("=".repeat(80));
  console.log();
  console.log("🔄 正在從 CoinGecko 獲取實時價格...");
  console.log();

  // 1. 查詢所有代幣餘額
  const balances = [];
  for (const [symbol, config] of Object.entries(TOKEN_CONFIG)) {
    const result = await getTokenBalance(symbol, config);
    if (result && parseFloat(result.balance) > 0) {
      balances.push(result);
    }
  }

  // 2. 計算總抵押品價值和加權 LTV
  let totalCollateralUSD = 0;
  let weightedLTV = 0;
  let weightedLiquidationThreshold = 0;

  console.log("📊 持倉明細:");
  console.log("-".repeat(80));

  for (const bal of balances) {
    const price = await getPriceInUSD(bal.symbol);
    const valueUSD = parseFloat(bal.balance) * price;
    totalCollateralUSD += valueUSD;

    console.log(
      `${bal.symbol.padEnd(12)} | 餘額: ${parseFloat(bal.balance)
        .toFixed(6)
        .padStart(15)} | 價值: $${valueUSD.toFixed(2).padStart(12)} | LTV: ${
        bal.ltv
      }% | 清算閾值: ${bal.liquidationThreshold}%`
    );
  }

  console.log("-".repeat(80));
  console.log(`💰 總抵押品價值: $${totalCollateralUSD.toFixed(2)}`);
  console.log();

  // 3. 計算加權平均 LTV 和清算閾值
  for (const bal of balances) {
    const price = await getPriceInUSD(bal.symbol);
    const valueUSD = parseFloat(bal.balance) * price;
    const weight = valueUSD / totalCollateralUSD;

    weightedLTV += bal.ltv * weight;
    weightedLiquidationThreshold += bal.liquidationThreshold * weight;
  }

  console.log("📈 風險指標:");
  console.log("-".repeat(80));
  console.log(`加權平均 LTV:              ${weightedLTV.toFixed(2)}%`);
  console.log(
    `加權平均清算閾值:          ${weightedLiquidationThreshold.toFixed(2)}%`
  );
  console.log();

  // 4. 計算借貸能力和清算線
  const maxBorrowCapacity = (totalCollateralUSD * weightedLTV) / 100;
  const liquidationLine =
    (totalCollateralUSD * weightedLiquidationThreshold) / 100;
  const safetyLine = (totalCollateralUSD * SAFETY_THRESHOLD) / 100;

  console.log("💳 借貸能力:");
  console.log("-".repeat(80));
  console.log(
    `最大借貸額度 (${weightedLTV.toFixed(2)}%):   $${maxBorrowCapacity.toFixed(
      2
    )}`
  );
  console.log(
    `清算線 (${weightedLiquidationThreshold.toFixed(
      2
    )}%):           $${liquidationLine.toFixed(2)}`
  );
  console.log(
    `安全線 (${SAFETY_THRESHOLD}% 清算線):          $${safetyLine.toFixed(2)}`
  );
  console.log();

  // 5. 假設當前債務 (需要從實際合約讀取)
  // 這裡你需要替換成實際的債務查詢
  const currentDebt = 1000; // 從 Debt Manager 或 Vault 查詢

  console.log("⚠️  當前狀態:");
  console.log("-".repeat(80));
  console.log(`當前債務:                  $${currentDebt.toFixed(2)}`);
  console.log(
    `剩餘借貸額度:              $${(maxBorrowCapacity - currentDebt).toFixed(
      2
    )}`
  );
  console.log(
    `距離清算線:                $${(liquidationLine - currentDebt).toFixed(2)}`
  );
  console.log(
    `距離安全線:                $${(safetyLine - currentDebt).toFixed(2)}`
  );
  console.log();

  // 6. 健康度評估
  const healthFactor =
    currentDebt > 0 ? liquidationLine / currentDebt : Infinity;

  const debtRatio =
    totalCollateralUSD > 0 ? (currentDebt / totalCollateralUSD) * 100 : 0;

  const remainingToSafety = safetyLine - currentDebt; // 距離安全線剩餘多少 USD

  console.log("🏥 健康度評估:");
  console.log("-".repeat(80));

  // 債務佔抵押 (%) 顯示
  console.log(
    `債務佔抵押比例:            ${
      currentDebt === 0 ? "0%" : `${debtRatio.toFixed(2)}%`
    }`
  );

  // 健康因子
  console.log(
    `健康因子 (清算線/債務):     ${
      healthFactor === Infinity ? "∞ (無債務)" : healthFactor.toFixed(2)
    }`
  );

  // 距離安全線
  console.log(
    `距離安全線剩餘空間:        ${
      currentDebt === 0
        ? "無債務"
        : remainingToSafety > 0
        ? `$${remainingToSafety.toFixed(2)}`
        : `❌ 已突破安全線 ${remainingToSafety.toFixed(2)}`
    }`
  );

  // 狀態判定
  if (currentDebt === 0) {
    console.log(`狀態:                      ✅ 無債務 - 完全安全`);
  } else if (healthFactor >= 1.5) {
    console.log(`狀態:                      ✅ 健康 - 安全`);
  } else if (healthFactor >= 1.2) {
    console.log(`狀態:                      ⚠️  警告 - 接近風險區域`);
  } else if (healthFactor >= 1.0) {
    console.log(`狀態:                      🚨 危險 - 接近清算`);
  } else {
    console.log(`狀態:                      ❌ 已達清算條件`);
  }

  console.log();
  console.log("=".repeat(80));

  // 7. 返回結構化數據
  return {
    totalCollateralUSD,
    weightedLTV,
    weightedLiquidationThreshold,
    maxBorrowCapacity,
    liquidationLine,
    safetyLine,
    currentDebt,
    healthFactor,
    balances,
  };
}

main().catch(console.error);
