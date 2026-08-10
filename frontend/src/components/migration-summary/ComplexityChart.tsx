import { Paper, Typography, Box } from '@mui/material';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import type { ComplexityBreakdown } from '../../types/migration';

interface ComplexityChartProps {
  breakdown: ComplexityBreakdown;
}

const COLORS = { simple: '#107C41', moderate: '#F7B500', complex: '#E8730A', veryComplex: '#C4314B' };

export function ComplexityChart({ breakdown }: ComplexityChartProps) {
  const data = [
    { name: 'Simple', value: breakdown.simple, color: COLORS.simple },
    { name: 'Moderate', value: breakdown.moderate, color: COLORS.moderate },
    { name: 'Complex', value: breakdown.complex, color: COLORS.complex },
    { name: 'Very Complex', value: breakdown.veryComplex, color: COLORS.veryComplex },
  ];
  const total = data.reduce((sum, d) => sum + d.value, 0);

  return (
    <Paper variant="outlined" sx={{ p: 2.5, height: '100%' }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
        Complexity breakdown
      </Typography>
      {total === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No complexity data available yet.
        </Typography>
      ) : (
        <Box sx={{ width: '100%', height: 220 }}>
          <ResponsiveContainer>
            <PieChart>
              <Pie data={data} dataKey="value" nameKey="name" innerRadius={50} outerRadius={80} paddingAngle={2}>
                {data.map((d) => (
                  <Cell key={d.name} fill={d.color} />
                ))}
              </Pie>
              <Tooltip />
              <Legend verticalAlign="bottom" height={28} />
            </PieChart>
          </ResponsiveContainer>
        </Box>
      )}
    </Paper>
  );
}
