// The settings of a collection. Two are secrets, so no message repeats a value.
import {
  type Environment,
  problemWithProjectRef,
} from "../scripts/deployment-settings.ts";
import type { Source } from "./source.ts";

/** What the jobs on GitHub need to reach our database. */
export type DatabaseAccess = { projectRef: string; key: string };

export type Settings = DatabaseAccess & {
  source: Source;
  acceptFewer: boolean;
};

// GitHub gives an empty value for a secret or an input that isn't set.
const valueIn = (env: Environment, name: string) =>
  env[name]?.trim() ? env[name] : "";

/** The access, to be used only if nothing is wrong with it. */
export function readDatabaseAccess(env: Environment): {
  access: DatabaseAccess;
  problems: string[];
} {
  const projectRef = valueIn(env, "SUPABASE_PROJECT_REF");
  const key = valueIn(env, "SUPABASE_COLLECTOR_KEY");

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
  return { access: { projectRef, key }, problems };
}

/** The settings, or everything that is wrong with them. */
export function readSettings(
  env: Environment,
  sources: Source[],
): { settings: Settings } | { problems: string[] } {
  const { access, problems } = readDatabaseAccess(env);
  const sourceName = valueIn(env, "COLLECT_SOURCE") || sources[0].name;
  const acceptFewer = valueIn(env, "COLLECT_ACCEPT_FEWER") || "false";

  const source = sources.find(({ name }) => name === sourceName);
  if (!source) {
    const names = sources.map(({ name }) => name).join(", ");
    problems.push(`COLLECT_SOURCE must be one of: ${names}`);
  }
  if (!["true", "false"].includes(acceptFewer)) {
    problems.push("COLLECT_ACCEPT_FEWER must be true or false");
  }

  return !source || problems.length > 0
    ? { problems }
    : {
        settings: {
          ...access,
          source,
          acceptFewer: acceptFewer === "true",
        },
      };
}
