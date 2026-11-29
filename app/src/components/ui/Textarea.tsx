import { TextareaHTMLAttributes, forwardRef, useId } from 'react';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, helperText, className = '', ...props }, ref) => {
    // Étiquette reliée au champ (2026-11-20) : annoncée par les lecteurs d'écran, un clic dessus place le curseur
    const idAuto = useId();
    const id = props.id ?? idAuto;
    // Erreur ou aide reliée au champ (note du 2026-11-29, constat 8) : annoncée par un lecteur d'écran sur le champ
    const description = error ? `${id}-erreur` : helperText ? `${id}-aide` : undefined;
    return (
      <div className="w-full">
        {label && (
          <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">
            {label}
            {props.required && <span className="text-error-600 ml-1">*</span>}
          </label>
        )}
        <textarea
          ref={ref}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={description}
          className={`input-field resize-y min-h-[100px] ${error ? 'border-error-500 focus:ring-error-500' : ''} ${className}`}
          {...props}
        />
        {error && (
          <p id={`${id}-erreur`} className="mt-1 text-sm text-error-600">
            {error}
          </p>
        )}
        {helperText && !error && (
          <p id={`${id}-aide`} className="mt-1 text-sm text-gray-500">
            {helperText}
          </p>
        )}
      </div>
    );
  },
);

Textarea.displayName = 'Textarea';
