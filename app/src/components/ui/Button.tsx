import { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, LinkProps } from 'react-router-dom';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: VarianteBouton;
  size?: TailleBouton;
  loading?: boolean;
  fullWidth?: boolean;
}

type VarianteBouton = 'primary' | 'secondary' | 'danger' | 'ghost';
type TailleBouton = 'sm' | 'md' | 'lg';

interface ApparenceBouton {
  variant?: VarianteBouton;
  size?: TailleBouton;
  fullWidth?: boolean;
  className?: string;
}

// Classes d'un bouton, partagées avec les liens qui ont l'apparence d'un bouton (LienBouton, LienExterneBouton) : un
// lien qui contient un bouton fait deux éléments interactifs imbriqués, que les lecteurs d'écran et la touche Tab
// traitent mal (point 13 de la note du 2026-11-29)
function classesBouton({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
}: ApparenceBouton): string {
  const baseClasses =
    'font-medium rounded-lg transition-colors duration-200 inline-flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed';

  const variantClasses = {
    primary: 'bg-primary-600 hover:bg-primary-700 text-white',
    secondary: 'bg-white hover:bg-gray-50 text-gray-700 border border-gray-300',
    danger: 'bg-error-600 hover:bg-error-700 text-white',
    ghost: 'hover:bg-gray-100 text-gray-700',
  };

  const sizeClasses = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-lg',
  };

  const widthClass = fullWidth ? 'w-full' : '';

  return `${baseClasses} ${variantClasses[variant]} ${sizeClasses[size]} ${widthClass} ${className}`;
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  className = '',
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      className={classesBouton({ variant, size, fullWidth, className })}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <Loader2 className="animate-spin mr-2 h-4 w-4" />}
      {children}
    </button>
  );
}

// Lien de l'application à l'apparence d'un bouton : un seul élément interactif, annoncé « lien »
export function LienBouton({ variant, size, fullWidth, className, ...props }: ApparenceBouton & LinkProps) {
  return <Link {...props} className={classesBouton({ variant, size, fullWidth, className })} />;
}

// Lien vers une adresse hors de l'application (pièce jointe, site officiel) à l'apparence d'un bouton
export function LienExterneBouton({
  variant,
  size,
  fullWidth,
  className,
  ...props
}: ApparenceBouton & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a {...props} className={classesBouton({ variant, size, fullWidth, className })} />;
}
