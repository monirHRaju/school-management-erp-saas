import { redirect } from 'next/navigation';

export default function IncomeRedirectPage() {
  redirect('/dashboard/income-expense?tab=in');
}
