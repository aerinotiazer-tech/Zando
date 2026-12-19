export function BrandLogo({ size = 32 }: { size?: number }) {
  const radius = size >= 40 ? 'rounded-[10px]' : 'rounded-[8px]';
  return (
    <img
      src="/images/zando-icon.jpg"
      alt="Zando"
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className={`shrink-0 ${radius} border border-black/10 object-cover`}
    />
  );
}
