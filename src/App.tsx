/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo } from 'react';
import { Plus, Trash2, Save, History, Calculator, TrendingUp, TrendingDown, ClipboardList, Share2, LogIn, LogOut, CheckCircle2, AlertCircle } from 'lucide-react';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Trade, CalculatorState } from './types';

export default function App() {
  const [trades, setTrades] = useState<Trade[]>([]);
  const [isGoogleConnected, setIsGoogleConnected] = useState(false);
  const [spreadsheetUrl, setSpreadsheetUrl] = useState('');
  const [isSavingToSheets, setIsSavingToSheets] = useState(false);
  const [checklist, setChecklist] = useState<boolean[]>(new Array(7).fill(false));
  const [calc, setCalc] = useState<CalculatorState>({
    riskAmount: 50,
    coin: '',
    entryPrice: '',
    stopLoss: '',
    takeProfit: '',
    leverage: '10',
    notes: '',
  });

  // Load trades and settings from localStorage
  useEffect(() => {
    const savedTrades = localStorage.getItem('trade_journal');
    if (savedTrades) {
      try {
        setTrades(JSON.parse(savedTrades));
      } catch (e) {
        console.error('Failed to parse trades', e);
      }
    }

    const savedUrl = localStorage.getItem('spreadsheet_url');
    if (savedUrl) setSpreadsheetUrl(savedUrl);

    checkAuthStatus();
  }, []);

  // Save trades to localStorage
  useEffect(() => {
    localStorage.setItem('trade_journal', JSON.stringify(trades));
  }, [trades]);

  // Save spreadsheet URL
  useEffect(() => {
    localStorage.setItem('spreadsheet_url', spreadsheetUrl);
  }, [spreadsheetUrl]);

  const checkAuthStatus = async () => {
    try {
      const res = await fetch('/api/auth/status');
      const data = await res.json();
      setIsGoogleConnected(data.isAuthenticated);
    } catch (e) {
      console.error('Failed to check auth status', e);
    }
  };

  const handleGoogleConnect = async () => {
    try {
      const res = await fetch('/api/auth/google/url');
      const data = await res.json();
      
      if (data.error) {
        alert(data.error);
        return;
      }

      const authWindow = window.open(data.url, 'google_oauth', 'width=600,height=700');
      
      if (!authWindow) {
        alert('Vui lòng cho phép popup để kết nối Google Sheets.');
      }
    } catch (e) {
      console.error('Failed to get auth URL', e);
    }
  };

  const handleGoogleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setIsGoogleConnected(false);
    } catch (e) {
      console.error('Failed to logout', e);
    }
  };

  // Listen for OAuth success
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        checkAuthStatus();
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const results = useMemo(() => {
    const entry = parseFloat(calc.entryPrice);
    const sl = parseFloat(calc.stopLoss);
    const tp = parseFloat(calc.takeProfit);
    const lev = parseFloat(calc.leverage) || 1;

    if (isNaN(entry) || isNaN(sl) || entry === sl) {
      return null;
    }

    const type = entry > sl ? 'LONG' : 'SHORT';
    const priceDiff = Math.abs(entry - sl);
    const volume = calc.riskAmount / priceDiff;
    const positionValue = volume * entry;
    const slPercent = (priceDiff / entry) * 100;
    
    let rr = 0;
    let profit = 0;
    
    if (!isNaN(tp)) {
      const tpDiff = Math.abs(tp - entry);
      rr = tpDiff / priceDiff;
      profit = calc.riskAmount * rr;
    }

    const margin = positionValue / lev;

    return {
      type,
      volume,
      positionValue,
      slPercent,
      profit,
      margin,
      rrRatio: rr,
    };
  }, [calc]);

  const handleSaveTrade = async () => {
    if (!results || !calc.coin) return;

    const newTrade: Trade = {
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      coin: calc.coin.toUpperCase(),
      type: results.type,
      entryPrice: parseFloat(calc.entryPrice),
      stopLoss: parseFloat(calc.stopLoss),
      takeProfit: parseFloat(calc.takeProfit) || 0,
      riskAmount: calc.riskAmount,
      volume: results.volume,
      positionValue: results.positionValue,
      rrRatio: results.rrRatio,
      profit: results.profit,
      margin: results.margin,
      notes: calc.notes,
      status: 'CLOSED',
    };

    // Save to local state
    setTrades([newTrade, ...trades]);

    // Save to Google Sheets if connected
    if (isGoogleConnected && spreadsheetUrl) {
      setIsSavingToSheets(true);
      try {
        const res = await fetch('/api/sheets/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ spreadsheetUrl, trade: newTrade }),
        });
        if (!res.ok) throw new Error('Failed to save to sheets');
      } catch (e) {
        console.error(e);
        alert('Không thể lưu vào Google Sheets. Vui lòng kiểm tra lại kết nối.');
      } finally {
        setIsSavingToSheets(false);
      }
    }

    // Reset some fields but keep risk
    setCalc(prev => ({
      ...prev,
      coin: '',
      entryPrice: '',
      stopLoss: '',
      notes: '',
    }));
  };

  const deleteTrade = (id: string) => {
    setTrades(trades.filter(t => t.id !== id));
  };

  const toggleChecklistItem = (index: number) => {
    const newChecklist = [...checklist];
    newChecklist[index] = !newChecklist[index];
    setChecklist(newChecklist);
  };

  const checklistScore = checklist.filter(Boolean).length;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#1E293B] font-sans p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Header */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-6">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              <Calculator className="w-8 h-8 text-blue-600" />
              TradeVol
            </h1>
            <p className="text-slate-500 mt-1">Tính toán khối lượng và nhật ký giao dịch chuyên nghiệp</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-4 bg-white p-3 rounded-xl border border-slate-200 shadow-sm">
              <div className="space-y-1">
                <Label htmlFor="risk-amount" className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Rủi ro mỗi lệnh ($)
                </Label>
                <Input
                  id="risk-amount"
                  type="number"
                  value={calc.riskAmount}
                  onChange={(e) => setCalc({ ...calc, riskAmount: parseFloat(e.target.value) || 0 })}
                  className="h-9 w-32 font-mono text-lg font-bold border-none focus-visible:ring-0 p-0"
                />
              </div>
            </div>
          </div>
        </header>

        {/* Google Sheets Integration Section */}
        <Card className="border-none shadow-md bg-white overflow-hidden">
          <CardHeader className="bg-slate-50/50 py-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Share2 className="w-5 h-5 text-emerald-500" />
                <CardTitle className="text-base">Kết nối Google Sheets</CardTitle>
              </div>
              {!isGoogleConnected ? (
                <Button variant="outline" size="sm" onClick={handleGoogleConnect} className="gap-2">
                  <LogIn className="w-4 h-4" />
                  Kết nối Google
                </Button>
              ) : (
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    Đã kết nối
                  </Badge>
                  <Button variant="ghost" size="sm" onClick={handleGoogleLogout} className="text-slate-400 hover:text-rose-500">
                    <LogOut className="w-4 h-4" />
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-4 items-end">
              <div className="flex-1 space-y-2">
                <Label htmlFor="sheet-url" className="text-xs text-slate-500">Link Google Sheets (Trống)</Label>
                <Input
                  id="sheet-url"
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  value={spreadsheetUrl}
                  onChange={(e) => setSpreadsheetUrl(e.target.value)}
                  className="h-10"
                />
              </div>
              <div className="text-[10px] text-slate-400 max-w-xs italic">
                * Khi lưu lệnh, dữ liệu sẽ tự động được đẩy lên file Sheets này.
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Calculator Section */}
          <Card className="lg:col-span-2 border-none shadow-xl bg-white overflow-hidden">
            <CardHeader className="bg-slate-50 border-b border-slate-100">
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-blue-500" />
                Máy tính vị thế
              </CardTitle>
              <CardDescription>Nhập thông số để tính toán khối lượng tối ưu</CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="coin">Tên Coin / Cặp tiền</Label>
                    <Input
                      id="coin"
                      placeholder="BTC/USDT"
                      value={calc.coin}
                      onChange={(e) => setCalc({ ...calc, coin: e.target.value })}
                      className="uppercase font-semibold"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="entry">Giá vào lệnh (Entry)</Label>
                    <Input
                      id="entry"
                      type="number"
                      placeholder="0.00"
                      value={calc.entryPrice}
                      onChange={(e) => setCalc({ ...calc, entryPrice: e.target.value })}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sl">Giá cắt lỗ (Stop Loss)</Label>
                    <Input
                      id="sl"
                      type="number"
                      placeholder="0.00"
                      value={calc.stopLoss}
                      onChange={(e) => setCalc({ ...calc, stopLoss: e.target.value })}
                      className="font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="tp">Giá chốt lời (Take Profit)</Label>
                    <Input
                      id="tp"
                      type="number"
                      placeholder="0.00"
                      value={calc.takeProfit}
                      onChange={(e) => setCalc({ ...calc, takeProfit: e.target.value })}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="leverage">Đòn bẩy (X)</Label>
                    <Input
                      id="leverage"
                      type="number"
                      placeholder="10"
                      value={calc.leverage}
                      onChange={(e) => setCalc({ ...calc, leverage: e.target.value })}
                      className="font-mono"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="notes">Ghi chú</Label>
                    <textarea
                      id="notes"
                      rows={2}
                      className="w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-sm ring-offset-white placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                      placeholder="Chiến lược, tâm lý..."
                      value={calc.notes}
                      onChange={(e) => setCalc({ ...calc, notes: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Live Results */}
              <AnimatePresence mode="wait">
                {results ? (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    className="mt-8 p-6 rounded-2xl bg-blue-50 border border-blue-100 grid grid-cols-2 md:grid-cols-3 gap-6"
                  >
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-blue-600 uppercase tracking-wider">Loại lệnh</p>
                      <div className="flex items-center gap-2">
                        {results.type === 'LONG' ? (
                          <TrendingUp className="w-5 h-5 text-emerald-500" />
                        ) : (
                          <TrendingDown className="w-5 h-5 text-rose-500" />
                        )}
                        <span className={`font-bold ${results.type === 'LONG' ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {results.type}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-blue-600 uppercase tracking-wider">Khối lượng (Vol)</p>
                      <p className="text-xl font-mono font-bold text-slate-900">
                        {results.volume.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-blue-600 uppercase tracking-wider">Tổng giá trị ($)</p>
                      <p className="text-xl font-mono font-bold text-slate-900">
                        ${results.positionValue.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-blue-600 uppercase tracking-wider">Dừng lỗ (%)</p>
                      <p className="text-xl font-mono font-bold text-slate-900">
                        {results.slPercent.toLocaleString(undefined, { maximumFractionDigits: 2 })}%
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-blue-600 uppercase tracking-wider">Tỷ lệ R:R đạt được</p>
                      <p className="text-xl font-mono font-bold text-slate-900">
                        {results.rrRatio.toLocaleString(undefined, { maximumFractionDigits: 2 })}R
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-blue-600 uppercase tracking-wider">Lợi nhuận mục tiêu</p>
                      <p className="text-xl font-mono font-bold text-emerald-600">
                        +${results.profit.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </p>
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-blue-600 uppercase tracking-wider">Kí quỹ (Margin)</p>
                      <p className="text-xl font-mono font-bold text-slate-900">
                        ${results.margin.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                      </p>
                    </div>
                  </motion.div>
                ) : (
                  <div className="mt-8 p-12 rounded-2xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-slate-400">
                    <ClipboardList className="w-12 h-12 mb-2 opacity-20" />
                    <p>Nhập thông số để xem kết quả tính toán</p>
                  </div>
                )}
              </AnimatePresence>

              <div className="mt-8 flex justify-end">
                <Button
                  onClick={handleSaveTrade}
                  disabled={!results || !calc.coin || isSavingToSheets}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-6 rounded-xl text-lg font-semibold shadow-lg shadow-blue-200 transition-all active:scale-95 disabled:opacity-50"
                >
                  {isSavingToSheets ? (
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                      className="w-5 h-5 border-2 border-white border-t-transparent rounded-full mr-2"
                    />
                  ) : (
                    <Save className="w-5 h-5 mr-2" />
                  )}
                  Lưu vào nhật ký
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Stats Summary */}
          <div className="space-y-6">
            <Card className="border-none shadow-lg bg-white">
              <CardHeader>
                <CardTitle className="text-lg">Tổng quan</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                  <span className="text-slate-500 text-sm">Tổng số lệnh</span>
                  <span className="font-bold">{trades.length}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-emerald-50 rounded-lg">
                  <span className="text-emerald-600 text-sm">Tổng lợi nhuận (Dự kiến)</span>
                  <span className="font-bold text-emerald-700">
                    ${trades.reduce((acc, t) => acc + t.profit, 0).toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center p-3 bg-rose-50 rounded-lg">
                  <span className="text-rose-600 text-sm">Tổng rủi ro</span>
                  <span className="font-bold text-rose-700">
                    ${trades.reduce((acc, t) => acc + t.riskAmount, 0).toLocaleString()}
                  </span>
                </div>
              </CardContent>
            </Card>

            <div className="p-6 rounded-2xl bg-gradient-to-br from-slate-800 to-slate-900 text-white shadow-xl border border-slate-700">
              <h3 className="font-bold text-lg mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                  BỘ 7 TIÊU CHÍ VÀO LỆNH
                </div>
                <Badge variant="outline" className="bg-slate-700 text-slate-200 border-slate-600">
                  {checklistScore}/7
                </Badge>
              </h3>
              <ul className="space-y-3 text-sm">
                {[
                  "1. CÓ GẦN HT/KC NÀO KHÔNG?",
                  "2. CÓ GẦN FIBO QUAN TRỌNG NÀO KHÔNG?",
                  "3. CÓ BOS/CHOCH CHƯA?",
                  "4. CÓ BỘ NẾN ĐẢO CHIỀU KHÔNG?",
                  "5. TRAP XONG CHƯA?",
                  "6. VOL NỔ CHƯA?",
                  "7. RSI PHÂN KỲ CHƯA? ĐI VÀO VÙNG QUÁ MUA/BÁN MẠNH CHƯA?"
                ].map((item, index) => (
                  <li 
                    key={index} 
                    className="flex gap-3 items-start group cursor-pointer"
                    onClick={() => toggleChecklistItem(index)}
                  >
                    <div className={`mt-1 w-5 h-5 rounded border flex-shrink-0 flex items-center justify-center transition-all duration-200 ${
                      checklist[index] 
                        ? 'bg-emerald-500 border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.4)]' 
                        : 'border-slate-600 group-hover:border-slate-400'
                    }`}>
                      {checklist[index] && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                    </div>
                    <span className={`transition-colors leading-tight ${
                      checklist[index] ? 'text-white font-medium' : 'text-slate-400 group-hover:text-slate-200'
                    }`}>
                      {item}
                    </span>
                  </li>
                ))}
              </ul>
              
              <div className="mt-6 pt-4 border-t border-slate-700">
                <Button 
                  className={`w-full gap-2 transition-all duration-300 ${
                    checklistScore >= 5 
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white' 
                      : checklistScore >= 3
                      ? 'bg-amber-600 hover:bg-amber-700 text-white'
                      : 'bg-slate-700 hover:bg-slate-600 text-slate-300'
                  }`}
                  onClick={() => {
                    const message = checklistScore >= 5 
                      ? `Tuyệt vời! Bạn đạt ${checklistScore}/7 tiêu chí. Đây là một thiết lập (setup) rất đẹp, có thể cân nhắc vào lệnh.`
                      : checklistScore >= 3
                      ? `Khá ổn. Bạn đạt ${checklistScore}/7 tiêu chí. Hãy cẩn thận và quản lý vốn chặt chẽ.`
                      : `Cảnh báo! Chỉ đạt ${checklistScore}/7 tiêu chí. Setup này có độ rủi ro cao, nên kiên nhẫn đợi thêm tín hiệu.`;
                    alert(message);
                  }}
                >
                  <ClipboardList className="w-4 h-4" />
                  Tổng kết tiêu chí
                </Button>
                <div className="mt-3 flex justify-center">
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    className="text-[10px] text-slate-500 hover:text-slate-300"
                    onClick={() => setChecklist(new Array(7).fill(false))}
                  >
                    Làm mới checklist
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Journal Section */}
        <Card className="border-none shadow-xl bg-white overflow-hidden">
          <CardHeader className="bg-slate-50 border-b border-slate-100 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <History className="w-5 h-5 text-slate-500" />
                Nhật ký giao dịch
              </CardTitle>
              <CardDescription>Lịch sử các lệnh đã thực hiện</CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => {
              if (confirm('Xóa toàn bộ nhật ký?')) setTrades([]);
            }}>
              Xóa tất cả
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/50">
                    <TableHead className="w-[100px]">Ngày</TableHead>
                    <TableHead>Coin</TableHead>
                    <TableHead>Loại</TableHead>
                    <TableHead className="text-right">Entry</TableHead>
                    <TableHead className="text-right">SL</TableHead>
                    <TableHead className="text-right">TP</TableHead>
                    <TableHead className="text-right">Vol</TableHead>
                    <TableHead className="text-right">R:R</TableHead>
                    <TableHead className="text-right">P/L ($)</TableHead>
                    <TableHead className="text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trades.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="h-32 text-center text-slate-400">
                        Chưa có dữ liệu giao dịch
                      </TableCell>
                    </TableRow>
                  ) : (
                    trades.map((trade) => (
                      <TableRow key={trade.id} className="hover:bg-slate-50/50 transition-colors">
                        <TableCell className="font-medium text-slate-500 text-xs text-nowrap">
                          {format(new Date(trade.date), 'dd/MM HH:mm')}
                        </TableCell>
                        <TableCell className="font-bold text-slate-900">{trade.coin}</TableCell>
                        <TableCell>
                          <Badge variant={trade.type === 'LONG' ? 'default' : 'destructive'} className="text-[10px] px-1.5 py-0">
                            {trade.type}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">{trade.entryPrice.toLocaleString()}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{trade.stopLoss.toLocaleString()}</TableCell>
                        <TableCell className="text-right font-mono text-xs">{trade.takeProfit.toLocaleString()}</TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          {trade.volume.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                        </TableCell>
                        <TableCell className="text-right font-bold">{trade.rrRatio}R</TableCell>
                        <TableCell className="text-right font-mono font-bold text-emerald-600">
                          +${trade.profit.toLocaleString()}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteTrade(trade.id)}
                            className="text-slate-400 hover:text-rose-500 hover:bg-rose-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
