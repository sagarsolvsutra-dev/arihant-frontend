import { useEffect, useRef, useState } from "react";

/**
 * Hold a field error, but hide it while the user is fixing the field.
 *
 * Returns:
 *   anchorRef  - put this on any element inside the field, so the hook can find the owning <form>
 *   shown      - the error to display right now (undefined while the user is typing)
 *   markTyped  - call from the control's onChange
 *
 * The error comes back on the next submit even when the message is identical, because the submit
 * listener is registered in the capture phase and runs before the form's own handler.
 */
export function useErrorUntilTyped(error?: string | null) {
  const [typed, setTyped] = useState(false);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const lastError = useRef(error);

  useEffect(() => {
    if (lastError.current !== error) {
      lastError.current = error;
      setTyped(false);
    }
  }, [error]);

  useEffect(() => {
    /*
      Validation in these apps runs from a button - a form submit on most screens, a plain
      onClick on the ones with no <form> at all. Both are covered by watching for a button press
      on the document in the capture phase, which runs before the handler that sets the new
      errors. Re-arming on an unrelated button costs nothing: un-hiding shows nothing unless the
      parent still has an error for this field.
    */
    const rearm = (event: Event) => {
      const target = event.target as HTMLElement | null;
      if (event.type === "submit" || target?.closest?.("button")) setTyped(false);
    };
    document.addEventListener("submit", rearm, true);
    document.addEventListener("click", rearm, true);
    return () => {
      document.removeEventListener("submit", rearm, true);
      document.removeEventListener("click", rearm, true);
    };
  }, []);

  return {
    anchorRef,
    shown: typed ? undefined : error || undefined,

    /**
     * Called from the control's onChange AND its onFocus: the error should go the moment the
     * person turns their attention to the field, not only once they have typed something.
     */
    markTyped: () => setTyped(true),
  };
}

export default useErrorUntilTyped;
