import { type ChangeEvent, type FocusEvent, useState } from "react";

import type { WrittenKind } from "../components/kind-choice";
import {
  KIND_FIELD_NAME,
  WRITTEN_KIND_ID,
} from "../components/submission-field-ids";
import { categoryNames } from "../texts/bg";

const kindButtons = () => [
  ...document.querySelectorAll<HTMLInputElement>(
    `input[type=radio][name=${KIND_FIELD_NAME}]`,
  ),
];

const nameOf = (button: HTMLInputElement) =>
  categoryNames[button.value as keyof typeof categoryNames];

const inSmallLetters = (text: string) => text.trim().toLocaleLowerCase("bg");

/** Writes the chosen kind into the field, if one is chosen. */
function showChosen() {
  const field = document.querySelector<HTMLInputElement>(`#${WRITTEN_KIND_ID}`);
  const chosen = kindButtons().find(({ checked }) => checked);
  if (field && chosen) field.value = nameOf(chosen);
}

/** Keeps the field for writing a kind and the buttons at the same choice. */
export function useWrittenKind(): WrittenKind {
  const [isUnknown, setIsUnknown] = useState(false);

  return {
    isUnknown,
    showChosen,
    onChoose() {
      showChosen();
      setIsUnknown(false);
    },
    onWrite({ target }: ChangeEvent<HTMLInputElement>) {
      const written = inSmallLetters(target.value);
      for (const button of kindButtons()) {
        button.checked = inSmallLetters(nameOf(button)) === written;
      }
      setIsUnknown(false);
    },
    onLeave({ target }: FocusEvent<HTMLInputElement>) {
      const isChosen = kindButtons().some(({ checked }) => checked);
      setIsUnknown(target.value.trim() !== "" && !isChosen);
    },
  };
}
