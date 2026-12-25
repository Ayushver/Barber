import './globals.css';

export const metadata = {
  title: 'Barber Shop | अपना टोकन बुक करें',
  description: 'QR स्कैन करें, मोबाइल नंबर डालें और अपना barber token व estimated waiting time देखें।',
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="hi"><body>{children}</body></html>;
}
