import { Redirect } from "expo-router";

/** Deep-link target after paying in the browser; the purchase screen handles the result. */
export default function PaymentReturn() {
  return <Redirect href="/" />;
}
