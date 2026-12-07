import { loadStats } from './loadStats';

export function Dashboard() {
  loadStats();

  return <section>Dashboard</section>;
}
