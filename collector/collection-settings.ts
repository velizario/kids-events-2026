// The settings of a collection. Two are secrets, so no message repeats a value.
import {
  type Environment,
  problemWithProjectRef,
} from "../scripts/deployment-settings.ts";
import { type Source, SOURCES } from "./sources.ts";

export type Settings = {
  projectRef: string;
  key: string;
  source: Source;
  acceptFewer: boolean;
};

/** The settings, or everything that is wrong with them. */
export function readSettings(
  env: Environment,
): { settings: Settings } | { problems: string[] } {
  // GitHub gives an empty value for a secret or an input that isn't set.
  const valueOf = (name: string) => (env[name]?.trim() ? env[name] : "");

  const projectRef = valueOf("SUPABASE_PROJECT_REF");
  const key = valueOf("SUPABASE_COLLECTOR_KEY");
  const sourceName = valueOf("COLLECT_SOURCE") || SOURCES[0].name;
  const acceptFewer = valueOf("COLLECT_ACCEPT_FEWER") || "false";

  const problems: string[] = [];
  if (projectRef === "") {
    problems.push("SUPABASE_PROJECT_REF isn't set");
  } else {
    const problem = problemWithProjectRef(projectRef);
    if (problem) problems.push(problem);
  }
  if (key === "") {
    problems.push("SUPABASE_COLLECTOR_KEY isn't set");
  } else if (!/^sb_secret_[\w-]+$/.test(key)) {
    problems.push(
      "SUPABASE_COLLECTOR_KEY must start with sb_secret_ and have only letters, digits, - and _ after it",
    );
  }
  const source = SOURCES.find(({ name }) => name === sourceName);
  if (!source) {
    const names = SOURCES.map(({ name }) => name).join(", ");
    problems.push(`COLLECT_SOURCE must be one of: ${names}`);
  }
  if (!["true", "false"].includes(acceptFewer)) {
    problems.push("COLLECT_ACCEPT_FEWER must be true or false");
  }

  return !source || problems.length > 0
    ? { problems }
    : {
        settings: {
          projectRef,
          key,
          source,
          acceptFewer: acceptFewer === "true",
        },
      };
}
