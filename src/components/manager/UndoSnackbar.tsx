interface UndoSnackbarProps { text: string; onUndo: () => void }

/** What was just switched, and the way back (8 seconds, useUndoToggle). */
export const UndoSnackbar = ({ text, onUndo }: UndoSnackbarProps) => (
  <div className="s-toast" role="status"><span>{text}</span><button type="button" onClick={onUndo}>Undo</button></div>
);
