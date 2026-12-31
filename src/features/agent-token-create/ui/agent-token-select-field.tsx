import { type ReactNode, useId } from 'react';

import { Field, FieldLabel } from '@/shared/ui/field';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

type Props<Value extends string | number> = {
  label: string;
  options: { value: Value; label: string }[];
  value: Value;
  onValueChange: (value: Value) => void;
  children?: ReactNode;
};

export function AgentTokenSelectField<Value extends string | number>({
  label,
  options,
  value,
  onValueChange,
  children,
}: Props<Value>) {
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select items={options} value={value} onValueChange={(next) => next !== null && onValueChange(next)}>
        <SelectTrigger id={id} className="min-h-11 w-full">
          <SelectValue className="min-w-0" />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value} className="min-h-11">
              <span className="wrap-anywhere whitespace-normal">{option.label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {children}
    </Field>
  );
}
