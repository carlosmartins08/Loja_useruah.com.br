import { useId, type ComponentProps } from 'react';

type TextFieldProps = ComponentProps<'input'> & {
  label: string;
  wrapperClassName?: string;
};

export function TextField({
  label, id, type = 'text', wrapperClassName = 'flex flex-col gap-2',
  className = 'bg-ruah-50 border border-ruah-100 rounded-xl px-6 py-4 text-xs focus:border-accent-gold outline-none transition-all',
  ...props
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div className={wrapperClassName}>
      <label htmlFor={inputId} className="text-xs font-semibold uppercase tracking-[0.12em] text-ruah-400">{label}</label>
      <input {...props} type={type} id={inputId} className={className} />
    </div>
  );
}

export function ActionButton({
  type = 'button',
  className = 'bg-ruah-950 text-white py-6 rounded-2xl font-bold uppercase text-xs tracking-[0.1em] hover:bg-accent-gold transition-all shadow-fancy',
  ...props
}: ComponentProps<'button'>) {
  return <button {...props} type={type} className={className} />;
}
