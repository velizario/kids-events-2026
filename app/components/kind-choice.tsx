import {
  type ChangeEventHandler,
  type FocusEventHandler,
  useEffect,
} from "react";

import { CATEGORIES } from "../domain/event-filters";
import { useScriptsRun } from "../lib/use-scripts-run";
import { categoryNames, fieldLabels, texts } from "../texts/bg";
import { ChoiceGroup } from "./choice-group";
import { fieldLook } from "./form-field";
import {
  fieldId,
  KIND_FIELD_NAME,
  WRITTEN_KIND_ID,
} from "./submission-field-ids";

const LIST_ID = "kinds";
const UNKNOWN_ID = "unknown-kind";

/** How the field for writing a kind and the buttons show the same choice. */
export type WrittenKind = {
  /** What is written is no kind of the site, and the field was left. */
  isUnknown: boolean;
  /** For when the field appears: a kind may be chosen already. */
  showChosen: () => void;
  onChoose: () => void;
  onWrite: ChangeEventHandler<HTMLInputElement>;
  onLeave: FocusEventHandler<HTMLInputElement>;
};

/**
 * The kind of event, as buttons and, with scripts, also a field to write it in.
 * Only the buttons are sent.
 */
export function KindChoice({
  chosen,
  mistake,
  written,
}: {
  chosen: string;
  mistake: string | null;
  written: WrittenKind;
}) {
  const scriptsRun = useScriptsRun();
  const { showChosen } = written;

  useEffect(() => {
    if (scriptsRun) showChosen();
  }, [scriptsRun, showChosen]);

  return (
    <ChoiceGroup
      id={fieldId("category")}
      name={KIND_FIELD_NAME}
      label={fieldLabels.category}
      options={CATEGORIES.map((category) => ({
        value: category,
        name: categoryNames[category],
      }))}
      chosen={chosen}
      mistake={mistake}
      onChoose={written.onChoose}
    >
      {/* It has its room before scripts run, so that nothing moves then. */}
      <div className={scriptsRun ? undefined : "invisible noscript:hidden"}>
        {/* It has no name, so it isn't sent. */}
        <input
          id={WRITTEN_KIND_ID}
          type="text"
          list={LIST_ID}
          aria-label={texts.writeKind}
          aria-describedby={written.isUnknown ? UNKNOWN_ID : undefined}
          placeholder={texts.writeKindExample}
          autoComplete="off"
          onChange={written.onWrite}
          onBlur={written.onLeave}
          className={`text-ellipsis placeholder:text-muted ${fieldLook(false)}`}
        />
        <datalist id={LIST_ID}>
          {CATEGORIES.map((category) => (
            <option key={category} value={categoryNames[category]} />
          ))}
        </datalist>
        {/* Always there, so that screen readers announce what appears in it. */}
        <p id={UNKNOWN_ID} role="status" className="text-muted not-empty:mt-1">
          {written.isUnknown && texts.unknownKind}
        </p>
      </div>
    </ChoiceGroup>
  );
}
