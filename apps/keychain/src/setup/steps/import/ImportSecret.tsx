/**
 * Import > step 1: enter a 12- or 24-word recovery phrase.
 * Mnemonic validity is checked via the typed client, which returns a structured
 * `invalidWordIndex` for highlighting.
 */
import { ActionButton, Alert, RadioGroup, Stack } from "@zillions/components";
import { useCallback, useState } from "react";

import { useWizard } from "../../SetupContext";
import type { MnemonicLength } from "../../model/secrets";
import { SeedPhraseList } from "../../ui/SeedPhraseList";

const SHORT = 12;
const LONG = 24;

export const ImportSecret = () => {
  const { state, dispatch, client } = useWizard();
  const { mnemonicLength } = state;

  const [words, setWords] = useState<string[]>(Array.from({ length: LONG }, () => ""));
  const [invalidWordIndex, setInvalidWordIndex] = useState<number>();
  const [mnemonicError, setMnemonicError] = useState<string>();

  const submitDisabled = words.slice(0, mnemonicLength).some((w) => !w);

  const onWordChange = useCallback((index: number, value: string) => {
    setWords((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  }, []);

  const onPaste = useCallback(
    (index: number, e: React.ClipboardEvent<HTMLInputElement>) => {
      const pasted = e.clipboardData
        .getData("Text")
        .trim()
        .split(/\s+/)
        .slice(0, LONG);
      if (pasted.length <= 1) return; // single word: default behavior
      e.preventDefault();
      if (pasted.length > SHORT) {
        dispatch({ type: "setMnemonicLength", length: 24 });
      }
      setWords((prev) => {
        const next = [...prev];
        for (let i = 0; i < pasted.length && index + i < next.length; i++) {
          next[index + i] = pasted[i];
        }
        return next;
      });
    },
    [dispatch]
  );

  const onChangeOption = (value: string): void => {
    dispatch({
      type: "setMnemonicLength",
      length: Number(value) as MnemonicLength,
    });
    setMnemonicError(undefined);
    setInvalidWordIndex(undefined);
  };

  const onSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (submitDisabled) return;

    const phraseWords = words.slice(0, mnemonicLength);
    const result = await client.validateMnemonic(phraseWords.join(" "));
    if (result.isValid) {
      setMnemonicError(undefined);
      setInvalidWordIndex(undefined);
      dispatch({ type: "setMnemonic", mnemonic: phraseWords });
      dispatch({ type: "goToStep", step: "import.name" });
    } else {
      setInvalidWordIndex(result.invalidWordIndex);
      setMnemonicError(result.error ?? "Invalid mnemonic");
    }
  };

  return (
    <Stack as="form" gap={4} onSubmit={onSubmit} className="flex-1 mt-2">
      <RadioGroup
        id="mnemonicLength"
        groupLabel="Number of seeds"
        value={String(mnemonicLength)}
        options={[
          { text: "12 words", value: "12" },
          { text: "24 words", value: "24" },
        ]}
        onChange={onChangeOption}
      />

      <Stack
        as="ul"
        gap={1}
        className="min-h-[60px] text-[13px] list-disc px-6 text-ink-2 font-medium"
      >
        <li>
          Enter your seed phrase in the right order without capitalisation,
          punctuation symbols or spaces.
        </li>
        <li>Or copy and paste your entire phrase.</li>
      </Stack>

      <div className="flex flex-col flex-1 gap-2.5">
        {mnemonicError && <Alert type="error">{mnemonicError}</Alert>}

        <SeedPhraseList
          sensitive={false}
          columns={mnemonicLength === 24 ? 4 : 3}
          invalidWordIndex={invalidWordIndex}
          words={words.slice(0, mnemonicLength)}
          onChange={onWordChange}
          onPaste={onPaste}
        />
      </div>

      <ActionButton
        size="lg"
        type="submit"
        data-testid="setup-import-keys-import-button"
        className="mt-auto"
        disabled={submitDisabled}
        backgroundHoverColor="black"
        textHoverColor="primary"
      >
        Next
      </ActionButton>
    </Stack>
  );
};
