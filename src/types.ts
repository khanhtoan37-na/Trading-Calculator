export interface Trade {
  id: string;
  date: string;
  coin: string;
  type: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskAmount: number;
  volume: number;
  positionValue: number;
  rrRatio: number;
  profit: number;
  margin: number;
  notes: string;
  status: 'OPEN' | 'CLOSED';
}

export interface CalculatorState {
  riskAmount: number;
  coin: string;
  entryPrice: string;
  stopLoss: string;
  takeProfit: string;
  leverage: string;
  notes: string;
}
