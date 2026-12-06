import { AuthGate } from '@/lib/auth';
import Shell from '@/components/Shell';

export default function DashLayout({ children }: { children: React.ReactNode }) {
  return <AuthGate><Shell>{children}</Shell></AuthGate>;
}
