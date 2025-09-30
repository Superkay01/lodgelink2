
import Container from '../ui/Container';
import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="border-t">
      <Container className="py-10 grid md:grid-cols-3 gap-8">
        <div>
          <h4 className="font-semibold">LodgeLink</h4>
          <p className="text-sm opacity-80 mt-2">Modern student housing marketplace.</p>
        </div>
        <div>
          <h5 className="font-semibold">Explore</h5>
          <ul className="mt-2 space-y-1 text-sm">
            <li><Link href="/listings">Listings</Link></li>
            <li><Link href="/faq">FAQ</Link></li>
            <li><Link href="/about">About</Link></li>
          </ul>
        </div>
        <div>
          <h5 className="font-semibold">Legal</h5>
          <ul className="mt-2 space-y-1 text-sm">
            <li><Link href="/privacy">Privacy</Link></li>
            <li><Link href="/terms">Terms</Link></li>
          </ul>
        </div>
        
      </Container>
      <div className="border-t py-4 text-center text-xs opacity-70">© {new Date().getFullYear()} LodgeLink</div>
    </footer>
  );
}
