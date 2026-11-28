export default function Footer() {
  return (
    <footer className="w-full py-space-xl">
      <div className="mx-auto w-full max-w-page px-margin text-center text-label-md text-on-surface-variant">
        © {new Date().getFullYear()} Bantai. Calm, instant QR payments.
      </div>
    </footer>
  );
}
