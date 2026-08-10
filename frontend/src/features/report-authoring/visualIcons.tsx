import TableChartRoundedIcon from '@mui/icons-material/TableChartRounded';
import GridViewRoundedIcon from '@mui/icons-material/GridViewRounded';
import StyleRoundedIcon from '@mui/icons-material/StyleRounded';
import PieChartRoundedIcon from '@mui/icons-material/PieChartRounded';
import DonutLargeRoundedIcon from '@mui/icons-material/DonutLargeRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import EqualizerRoundedIcon from '@mui/icons-material/EqualizerRounded';
import ShowChartRoundedIcon from '@mui/icons-material/ShowChartRounded';
import AreaChartOutlined from '@mui/icons-material/StackedLineChartRounded';
import ScatterPlotRoundedIcon from '@mui/icons-material/ScatterPlotRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import FilterAltRoundedIcon from '@mui/icons-material/FilterAltRounded';
import MapRoundedIcon from '@mui/icons-material/MapRounded';
import SpeedRoundedIcon from '@mui/icons-material/SpeedRounded';
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded';
import TitleRoundedIcon from '@mui/icons-material/TitleRounded';
import ImageRoundedIcon from '@mui/icons-material/ImageRounded';
import CropSquareRoundedIcon from '@mui/icons-material/CropSquareRounded';
import type { SvgIconComponent } from '@mui/icons-material';
import type { PBIVisualType } from './types';

export const VISUAL_ICONS: Record<PBIVisualType, SvgIconComponent> = {
  table: TableChartRoundedIcon,
  matrix: GridViewRoundedIcon,
  card: StyleRoundedIcon,
  pieChart: PieChartRoundedIcon,
  donutChart: DonutLargeRoundedIcon,
  columnChart: BarChartRoundedIcon,
  barChart: EqualizerRoundedIcon,
  lineChart: ShowChartRoundedIcon,
  areaChart: AreaChartOutlined,
  scatterChart: ScatterPlotRoundedIcon,
  treemap: AccountTreeRoundedIcon,
  slicer: FilterAltRoundedIcon,
  map: MapRoundedIcon,
  gauge: SpeedRoundedIcon,
  kpi: InsightsRoundedIcon,
  textbox: TitleRoundedIcon,
  image: ImageRoundedIcon,
  rectangle: CropSquareRoundedIcon,
};
