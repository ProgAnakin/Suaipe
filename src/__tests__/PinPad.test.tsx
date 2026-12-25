import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LanguageProvider } from "@/i18n/LanguageContext";
import { translations } from "@/i18n/translations";

const verify = vi.fn();
vi.mock("@/lib/verifyStaffPin", () => ({ verifyStaffPin: (pin: string) => verify(pin) }));
import { PinPad } from "@/components/PinPad";
import { PIN_MAX } from "@/hooks/usePinEntry";

const t = translations.en;
const type = (digits: string) => [...digits].forEach((d) => fireEvent.click(screen.getByRole("button", { name: `Digit ${d}` })));
const confirm = () => screen.getByRole("button", { name: t.admin.pinStep.confirm });
const setup = () => {
  const onValid = vi.fn();
  render(<LanguageProvider><PinPad onValid={onValid} /></LanguageProvider>);
  return onValid;
};

beforeEach(() => { localStorage.setItem("wb_lang", "en"); verify.mockReset(); });

describe("PinPad", () => {
  // the deployment guide asks for "six digits or more"; the pads used to send the PIN at the fourth digit
  it.each(["1234", "123456", "9081726354"])("sends the whole PIN, whatever its length: %s", async (pin) => {
    verify.mockResolvedValue({ valid: true, locked_seconds: 0 });
    const onValid = setup();
    type(pin);
    expect(verify).not.toHaveBeenCalled();
    fireEvent.click(confirm());
    await waitFor(() => expect(onValid).toHaveBeenCalledTimes(1));
    expect(verify).toHaveBeenCalledExactlyOnceWith(pin);
  });

  it("cannot be sent before the fourth digit, and stops at the maximum", async () => {
    verify.mockResolvedValue({ valid: false, locked_seconds: 0 });
    setup();
    type("123");
    expect(confirm()).toBeDisabled();
    type("4".repeat(PIN_MAX));
    fireEvent.click(confirm());
    await screen.findByText(t.changeEmail.pinError);
    expect(verify.mock.calls[0][0]).toHaveLength(PIN_MAX);
  });

  it("backspace removes one digit; a wrong PIN clears the pad for the next try", async () => {
    verify.mockResolvedValue({ valid: false, locked_seconds: 0 });
    const onValid = setup();
    type("12349");
    fireEvent.click(screen.getByRole("button", { name: "Backspace" }));
    fireEvent.click(confirm());
    await screen.findByText(t.changeEmail.pinError);
    expect(verify).toHaveBeenCalledWith("1234");
    expect(confirm()).toBeDisabled();
    expect(onValid).not.toHaveBeenCalled();
  });

  it("without a connection it says so, instead of calling the PIN wrong", async () => {
    verify.mockResolvedValue(null);
    setup();
    type("1234");
    fireEvent.click(confirm());
    await screen.findByText(t.admin.pinStep.unreachable);
    expect(screen.queryByText(t.changeEmail.pinError)).toBeNull();
  });

  it("a lockout shows the countdown and ignores the keys", async () => {
    verify.mockResolvedValue({ valid: false, locked_seconds: 90 });
    setup();
    type("1234");
    fireEvent.click(confirm());
    await screen.findByText(t.changeEmail.tooManyAttempts(90));
    type("1234");
    fireEvent.click(confirm());
    expect(verify).toHaveBeenCalledTimes(1);
  });
});
