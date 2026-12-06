import Image from 'next/image';

const icons = {
  'add-section': [18, 11, 11],
  'add-material': [15, 9, 9],
  rename: [14, 11, 11],
  delete: [15, 10, 12],
  save: [16, 12, 12],
  remove: [16, 10, 10],
  warning: [18, 17, 15],
  close: [18, 11, 11],
  'confirm-delete': [16, 11, 12],
  saved: [18, 15, 15],
} as const;

export function SettingsIcon({ name }: { name: keyof typeof icons }) {
  const [slot, width, height] = icons[name];
  return (
    <span
      aria-hidden="true"
      className="inline-grid shrink-0 place-items-center"
      style={{ width: slot, height: slot }}
    >
      <Image
        src={`/figma/settings/${name}.svg`}
        alt=""
        width={width}
        height={height}
      />
    </span>
  );
}
