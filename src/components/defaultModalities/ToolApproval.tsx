/* eslint-disable react/prop-types */
import { clsx } from "clsx";
import { type FC, useEffect, useId, useState } from "react";

import {
  ResponseType,
  type Subscriber,
  type ToolApprovalPayload,
  type ToolApprovalResultPayload,
} from "../../core";
import { type CustomModalityComponent } from "../../interface";
import { en, useCopy } from "../../utils/useCopy";
import { useIcons } from "../../utils/useIcons";
import { TextButton, TextButtonGroup } from "../ui/TextButton";

type ApprovalOutcome = "approved" | "declined" | "no_decision" | "asked_again";

const OUTCOMES: readonly ApprovalOutcome[] = [
  "approved",
  "declined",
  "no_decision",
  "asked_again",
];

const cardClassName =
  "w-full max-w-80 rounded-inner border border-solid border-primary-10 bg-secondary-40 text-primary";

/**
 * Whether `text` is the question a `ToolApproval` modality already puts to the user, so the
 * message carrying it should not be shown a second time.
 */
export const isApprovalQuestion = (
  modalities: Record<string, unknown> | undefined,
  text: string,
): boolean => {
  const card = modalities?.ToolApproval as ToolApprovalPayload | undefined;
  return card?.message != null && text.trim() === card.message.trim();
};

const outcomeOf = (
  responses: Parameters<Subscriber>[0],
  approvalId: string,
): ApprovalOutcome | null => {
  for (const response of responses) {
    if (response.type !== ResponseType.Application) continue;
    const modalities = response.payload.modalities as
      | {
          ToolApprovalResult?: ToolApprovalResultPayload;
          ToolApproval?: ToolApprovalPayload;
        }
      | undefined;
    const result = modalities?.ToolApprovalResult;
    if (result?.approvalId === approvalId) {
      const reported: unknown = result.outcome;
      return OUTCOMES.includes(reported as ApprovalOutcome)
        ? (reported as ApprovalOutcome)
        : "no_decision";
    }
    if (modalities?.ToolApproval?.replaces === approvalId) return "asked_again";
  }
  return null;
};

const Question: FC<{ id?: string; text?: string }> = ({ id, text }) =>
  text == null || text === "" ? null : (
    <p id={id} className="text-base break-words">
      {text}
    </p>
  );

const AnsweredApproval: FC<{
  data: ToolApprovalPayload;
  outcome: ApprovalOutcome;
  className?: string;
}> = ({ data, outcome, className }) => {
  const { ArrowDown, ArrowRight, Check, Close, Error } = useIcons();
  const copy = (useCopy().toolApproval ?? en.toolApproval).outcomes[outcome];
  const [open, setOpen] = useState(false);
  const StatusIcon =
    outcome === "approved" ? Check : outcome === "declined" ? Close : Error;
  return (
    <div
      role="status"
      data-approval-outcome={outcome}
      className={clsx(cardClassName, className)}
    >
      <button
        type="button"
        aria-expanded={open}
        className={clsx(
          "w-full px-4 py-2 flex items-center gap-2 text-left text-sm text-primary-60",
          "focus:outline focus:outline-solid focus:outline-2 focus:outline-offset-1 focus:outline-focus",
          open && "border-b border-solid border-primary-10",
        )}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {open ? <ArrowDown size={12} /> : <ArrowRight size={12} />}
        <span>{copy.title}</span>
      </button>
      {open ? (
        <div className="px-4 py-3 space-y-2">
          <Question text={data.message} />
          <p
            className={clsx("flex items-center gap-1 text-sm", {
              "text-success-primary": outcome === "approved",
              "text-error-primary": outcome === "declined",
              "text-primary-60":
                outcome === "no_decision" || outcome === "asked_again",
            })}
          >
            <StatusIcon size={16} />
            {copy.status}
          </p>
        </div>
      ) : null}
    </div>
  );
};

/**
 * The `ToolApproval` modality. Answered with `structured.toolApproval`; the card settles from a
 * later `ToolApprovalResult`, or from a new `ToolApproval` that `replaces` it.
 */
export const ToolApproval: CustomModalityComponent<ToolApprovalPayload> = ({
  data,
  className,
  conversationHandler,
  enabled,
}) => {
  const copy = useCopy().toolApproval ?? en.toolApproval;
  const { Check, Close } = useIcons();
  const questionId = useId();
  const [clicked, setClicked] = useState<boolean | null>(null);
  const [outcome, setOutcome] = useState<ApprovalOutcome | null>(null);
  useEffect(() => {
    const handleResponses: Subscriber = (responses) => {
      setOutcome(outcomeOf(responses, data.approvalId));
    };
    return conversationHandler.subscribe(handleResponses);
  }, [conversationHandler, data.approvalId]);

  const actions =
    data.actions != null && data.actions.length > 0
      ? data.actions
      : [
          { id: "allow", label: copy.approve, approved: true },
          { id: "deny", label: copy.deny, approved: false },
        ];
  const shown: ApprovalOutcome | null =
    outcome ??
    (clicked === true ? "approved" : clicked === false ? "declined" : null);
  if (shown != null) {
    return (
      <AnsweredApproval data={data} outcome={shown} className={className} />
    );
  }
  return (
    <div
      role="group"
      aria-labelledby={questionId}
      className={clsx(cardClassName, "p-4 space-y-3", className)}
    >
      <p className="text-sm text-primary-60">{copy.needed}</p>
      <Question id={questionId} text={data.message} />
      <TextButtonGroup role="group" aria-label={copy.needed}>
        {actions.map((action) => (
          <TextButton
            key={action.id}
            type="grouped"
            Icon={action.approved ? Check : Close}
            label={action.label}
            onClick={
              enabled
                ? () => {
                    setClicked(action.approved);
                    conversationHandler.sendStructured({
                      toolApproval: {
                        approvalId: data.approvalId,
                        approved: action.approved,
                      },
                      utterance: action.label,
                    });
                  }
                : undefined
            }
          />
        ))}
      </TextButtonGroup>
    </div>
  );
};

/** `ToolApprovalResult` only settles a {@link ToolApproval} card; it has nothing to show itself. */
export const ToolApprovalResult: CustomModalityComponent<unknown> = () => null;
