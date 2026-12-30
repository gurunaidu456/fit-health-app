import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CircularProgress } from './CircularProgress';

interface FoodNutritionChartsProps {
  calories: number;
  calorieGoal: number;
  protein: number;
  proteinGoal: number;
  carbs: number;
  fat: number;
  fiber: number;
  mealBreakdown: { category: string; calories: number }[];
}

export function FoodNutritionCharts({
  calories,
  calorieGoal,
  protein,
  proteinGoal,
  carbs,
  fat,
  fiber,
  mealBreakdown,
}: FoodNutritionChartsProps) {
  const safeGoal = Math.max(1, calorieGoal);
  const caloriePct = Math.min(100, Math.round((calories / safeGoal) * 100));
  const remaining = Math.max(0, safeGoal - calories);
  const proteinPct = Math.min(100, Math.round((protein / Math.max(1, proteinGoal)) * 100));

  // Macro calorie contribution estimates (4 kcal/g P, 4 kcal/g C, 9 kcal/g F)
  const pKcal = Math.max(0, protein * 4);
  const cKcal = Math.max(0, carbs * 4);
  const fKcal = Math.max(0, fat * 9);
  const totalMacroKcal = pKcal + cKcal + fKcal;

  const macroData =
    totalMacroKcal > 0
      ? [
          { name: 'Protein', grams: protein, kcal: Math.round(pKcal), color: '#15803D' },
          { name: 'Carbs', grams: carbs, kcal: Math.round(cKcal), color: '#16A34A' },
          { name: 'Fat', grams: fat, kcal: Math.round(fKcal), color: '#86EFAC' },
        ]
      : [{ name: 'No meals logged', grams: 1, kcal: 1, color: '#DCFCE7' }];

  const carbGoal = Math.max(100, Math.round((safeGoal * 0.45) / 4));
  const fatGoal = Math.max(35, Math.round((safeGoal * 0.27) / 9));
  const fiberGoal = 30;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      {/* Calorie Ring & Macro Progress Indicators */}
      <div className="lg:col-span-5 fit-card-food p-5 flex flex-col justify-between gap-4">
        <div className="flex items-center gap-4">
          <CircularProgress
            value={caloriePct}
            size={104}
            strokeWidth={9}
            trackColor="#DCFCE7"
            progressColor="#16A34A"
            label={`Calories ${caloriePct}% of daily goal`}
          >
            <span className="font-display text-2xl font-bold text-green-950 tabular-nums leading-none">
              {caloriePct}%
            </span>
            <span className="text-[10px] font-medium text-green-700 mt-1">
              of goal
            </span>
          </CircularProgress>

          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#16A34A]">
              Daily Energy Budget
            </p>
            <p className="font-display text-2xl font-bold text-green-950 tabular-nums mt-0.5">
              {remaining} kcal
            </p>
            <p className="text-xs text-green-800/80 tabular-nums">
              remaining of {safeGoal} kcal
            </p>
            <p className="text-[11px] text-slate-500 tabular-nums mt-1">
              {calories} kcal logged today
            </p>
          </div>
        </div>

        <div className="space-y-3 pt-2 border-t border-green-100">
          {[
            { label: 'Protein', current: protein, goal: proteinGoal, unit: 'g', color: 'bg-[#15803D]' },
            { label: 'Carbs', current: carbs, goal: carbGoal, unit: 'g', color: 'bg-[#16A34A]' },
            { label: 'Fat', current: fat, goal: fatGoal, unit: 'g', color: 'bg-emerald-400' },
            { label: 'Fibre', current: fiber, goal: fiberGoal, unit: 'g', color: 'bg-green-300' },
          ].map((item) => {
            const pct = Math.min(100, Math.round((item.current / Math.max(1, item.goal)) * 100));
            return (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-semibold text-green-950">{item.label}</span>
                  <span className="text-green-800">
                    {item.current}{item.unit} / {item.goal}{item.unit}{' '}
                    <span className="text-slate-400">&middot; {pct}%</span>
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-green-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.color} transition-all duration-500`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <p className="text-[11px] text-green-800/75 tabular-nums">
          Protein target progress: <strong>{proteinPct}%</strong> complete
        </p>
      </div>

      {/* Macro Breakdown Donut */}
      <div className="lg:col-span-3 fit-card-food p-5 flex flex-col justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#16A34A]">Macro Split</p>
          <h3 className="font-display text-lg font-bold text-green-950">
            Energy Share
          </h3>
        </div>

        <div className="h-44 w-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={macroData}
                dataKey="kcal"
                nameKey="name"
                innerRadius={48}
                outerRadius={70}
                paddingAngle={totalMacroKcal > 0 ? 3 : 0}
                stroke="none"
              >
                {macroData.map((entry) => (
                  <Cell key={entry.name} fill={entry.color} />
                ))}
              </Pie>
              {totalMacroKcal > 0 && (
                <Tooltip
                  formatter={(value: unknown, name: unknown) => [
                    `${value} kcal (${Math.round((Number(value) / totalMacroKcal) * 100)}%)`,
                    String(name),
                  ]}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #BBF7D0',
                    boxShadow: '0 8px 20px rgba(20, 83, 45, 0.12)',
                    fontSize: '12px',
                  }}
                />
              )}
            </PieChart>
          </ResponsiveContainer>
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span className="font-display text-lg font-bold text-green-950 tabular-nums">
              {totalMacroKcal > 0 ? Math.round(totalMacroKcal) : 0}
            </span>
            <span className="text-[10px] text-green-700">macro kcal</span>
          </div>
        </div>

        <div className="space-y-1.5 text-xs tabular-nums">
          {[
            { label: 'Protein', grams: protein, color: '#15803D', kcal: pKcal },
            { label: 'Carbs', grams: carbs, color: '#16A34A', kcal: cKcal },
            { label: 'Fat', grams: fat, color: '#86EFAC', kcal: fKcal },
          ].map((m) => (
            <div key={m.label} className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-slate-700">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: m.color }}
                />
                {m.label}
              </span>
              <span className="font-semibold text-green-950">
                {m.grams}g{' '}
                <span className="font-normal text-slate-400">
                  {totalMacroKcal > 0 ? `${Math.round((m.kcal / totalMacroKcal) * 100)}%` : '0%'}
                </span>
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Meal Calorie Distribution Chart */}
      <div className="lg:col-span-4 fit-card-food p-5 flex flex-col justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#16A34A]">By Meal</p>
          <h3 className="font-display text-lg font-bold text-green-950">
            Calorie Distribution
          </h3>
        </div>

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={mealBreakdown} margin={{ top: 8, right: 6, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#DCFCE7" vertical={false} />
              <XAxis
                dataKey="category"
                tick={{ fontSize: 11, fill: '#166534', fontWeight: 500 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: '#166534' }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: '#F0FDF4' }}
                formatter={(val: unknown) => [`${val} kcal`, 'Calories']}
                contentStyle={{
                  borderRadius: '12px',
                  border: '1px solid #BBF7D0',
                  boxShadow: '0 8px 20px rgba(20, 83, 45, 0.12)',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="calories" fill="#16A34A" radius={[8, 8, 2, 2]} maxBarSize={42} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <p className="text-[11px] text-green-800/75">
          Balanced energy spread across all four meals supports steady focus and recovery.
        </p>
      </div>
    </div>
  );
}
