import { ServerNpmReleaseError } from "@t3tools/contracts/server";

import * as Cause from "effect/Cause";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { msg, mSource } from "gt-react";
import { type MessageResolver } from "../i18n/messages";
import { forkTrackReleaseAtom } from "./forkRelease";

const isServerNpmReleaseError = Schema.is(ServerNpmReleaseError);

export function npmReleaseFailureMessage(
  cause: Cause.Cause<unknown>,
  resolve: MessageResolver = mSource,
): string {
  const error = Option.getOrUndefined(Cause.findErrorOption(cause));
  return isServerNpmReleaseError(error)
    ? error.message
    : resolve(msg("Could not check this fork’s GitHub releases. Try again later."));
}

export const npmReleaseAtom = forkTrackReleaseAtom;
