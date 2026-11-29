import { ClipboardList, QrCode, ChartNoAxesColumn } from 'lucide-react-native';

export const modules = [
  { id: 'orders', label: 'Orders', icon: ClipboardList, part: 3, description: 'Follow the progress of orders during service.' },
  { id: 'qr-menu', label: 'QR Menu', icon: QrCode, part: 4, description: 'Share a customer-facing menu.' },
  { id: 'reports', label: 'Reports', icon: ChartNoAxesColumn, part: 5, description: 'Review restaurant activity over time.' },
] as const;

export const moreModules = modules.slice(1);

