import type { MenuItem, MenuModifierGroup, ModifierSelection } from "../../../server/catalog";

export const selectionMinimum = (group: MenuModifierGroup) => Math.max(group.minSelections ?? 0, group.required ? 1 : 0);
export const selectionMaximum = (group: MenuModifierGroup) => group.maxSelections ?? Math.max(1, group.options.length, selectionMinimum(group));
export function isMenuItemOrderable(item: MenuItem | null | undefined): item is MenuItem {
  return Boolean(item && item.available !== false && item.orderable !== false && (item.modifierGroups || []).every(group => {
    const minimum = selectionMinimum(group);
    const maximum = selectionMaximum(group);
    return Number.isSafeInteger(minimum) && minimum >= 0 && Number.isSafeInteger(maximum) && maximum >= minimum && group.options.filter(option => option.available !== false).length >= minimum;
  }));
}

export function normaliseSelections(
  selections: ModifierSelection[]
): ModifierSelection[] {
  return selections
    .filter(selection => selection.optionIds.length > 0)
    .map(selection => ({
      groupId: selection.groupId,
      optionIds: [...selection.optionIds].sort(),
    }))
    .sort((left, right) => left.groupId.localeCompare(right.groupId));
}

export function selectionKey(itemId: string, selections: ModifierSelection[]) {
  return `${itemId}:${JSON.stringify(normaliseSelections(selections))}`;
}

export function selectedOptionNames(
  item: MenuItem,
  selections: ModifierSelection[]
) {
  return normaliseSelections(selections).flatMap(selection => {
    const group = item.modifierGroups?.find(
      candidate => candidate.id === selection.groupId
    );
    if (!group) return [];
    return selection.optionIds.flatMap(optionId => {
      const option = group.options.find(candidate => candidate.id === optionId);
      return option ? [option.name] : [];
    });
  });
}

export function getMenuItemUnitPrice(
  item: MenuItem,
  selections: ModifierSelection[]
) {
  const addOns = normaliseSelections(selections).reduce((sum, selection) => {
    const group = item.modifierGroups?.find(
      candidate => candidate.id === selection.groupId
    );
    if (!group) return sum;
    return (
      sum +
      selection.optionIds.reduce((groupSum, optionId) => {
        const option = group.options.find(
          candidate => candidate.id === optionId
        );
        return groupSum + Math.round((option?.price ?? 0) * 100);
      }, 0)
    );
  }, 0);

  return (Math.round(item.price * 100) + addOns) / 100;
}
