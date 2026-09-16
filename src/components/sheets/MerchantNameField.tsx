import { useMutation, useQuery } from "convex/react";
import { Store } from "lucide-react";
import type { ReactNode } from "react";
import { useMemo } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { api } from "../../../convex/_generated/api";
import { SearchableCreatableSelect } from "../ui/SearchableCreatableSelect";
import { SheetFieldRow } from "./SheetFieldRow";

type MerchantNameFieldProps = {
  userId: Id<"users"> | null;
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  icon?: ReactNode;
  enabled?: boolean;
  variant?: "sheet" | "input";
  className?: string;
};

export function MerchantNameField({
  userId,
  value,
  onChange,
  label,
  placeholder = "Select or add",
  icon = <Store className="h-4 w-4" />,
  enabled = true,
  variant = "sheet",
  className,
}: MerchantNameFieldProps) {
  const merchants = useQuery(
    api.merchants.list,
    userId && enabled ? { userId } : "skip",
  );
  const createMerchant = useMutation(api.merchants.create);

  const options = useMemo(() => {
    const rows = (merchants ?? []).map((row) => ({
      value: row.name,
      label: row.name,
    }));
    if (value.trim() && !rows.some((row) => row.value.toLowerCase() === value.trim().toLowerCase())) {
      rows.unshift({ value: value.trim(), label: value.trim() });
    }
    return rows;
  }, [merchants, value]);

  const handleChange = async (next: string) => {
    const name = next.trim();
    onChange(name);
    if (!userId || !name) return;
    try {
      await createMerchant({ userId, name });
    } catch {
      // Keep the typed value even if save-to-directory fails.
    }
  };

  const select = (
    <SearchableCreatableSelect
      variant={variant === "sheet" ? "field" : "input"}
      value={value}
      onChange={(next) => void handleChange(next)}
      options={options}
      placeholder={placeholder}
      disabled={!userId || merchants === undefined}
      ariaLabel={label}
      createLabel={(query) => `Add "${query}"`}
    />
  );

  if (variant === "input") {
    return <div className={className}>{select}</div>;
  }

  return (
    <SheetFieldRow icon={icon} label={label}>
      {select}
    </SheetFieldRow>
  );
}
