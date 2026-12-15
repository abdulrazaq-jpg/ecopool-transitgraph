
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import {
    AlertCircle,
    ArrowLeft,
    CheckCircle,
    Eye,
    EyeOff,
    Lock,
    Zap,
} from "lucide-react";
import { API_URL } from "../config/api";

export default function ResetPassword() {
    const [searchParams] = useSearchParams();
    const { token: paramToken } = useParams();
    const navigate = useNavigate();
    const token = (paramToken || searchParams.get("token") || "").trim();

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [successMessage, setSuccessMessage] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError("");

        if (!password || !confirmPassword) {
            setError("Please fill in all fields.");
            return;
        }

        if (password.length < 8) {
            setError("Password must contain at least 8 characters.");
            return;
        }

        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        if (!token) {
            setError("Invalid or missing password reset link.");
            return;
        }

        try {
            setLoading(true);

            const response = await axios.post(
                `${API_URL}/api/auth/reset-password`,
                {
                    token,
                    password,
                    confirmPassword
                }
            );

            const successMsg =
                response.data.message ||
                "Password reset successful! You can now log in with your new password.";
            setSuccessMessage(successMsg);
            setSuccess(true);
        } catch (err) {
            if (!err.response) {
                setError(
                    "Unable to connect to the server. Please check your internet connection and try again."
                );
                return;
            }

            const responseData = err.response?.data;

            if (responseData?.errors?.length) {
                setError(
                    responseData.errors.map((item) => item.msg).join(" ")
                );
            } else {
                setError(
                    responseData?.message ||
                    "Unable to reset password. Please request a new reset link."
                );
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!success) return;

        const redirectTimer = setTimeout(() => {
            navigate("/login", {
                replace: true,
                state: {
                    successMessage:
                        successMessage ||
                        "Password reset successful! You can now log in with your new password."
                }
            });
        }, 1800);

        return () => clearTimeout(redirectTimer);
    }, [success, successMessage, navigate]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#effcf4] px-4 py-12">

            <div className="w-full max-w-md rounded-3xl bg-white p-8 shadow-xl sm:p-10">

                {/* Logo */}
                <Link to="/" className="mb-10 flex items-center justify-center gap-2">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#00a843] text-white">
                        <Zap className="icon-lg" aria-hidden="true" />
                    </div>

                    <span className="text-3xl font-bold text-[#111827]">
                        Eco<span className="text-[#00a843]">Pool</span>
                    </span>
                </Link>

                {/* Heading */}
                <div className="text-center">
                    <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-[#e8f9ee] text-[#00a843]">
                        <Lock className="icon-xl" aria-hidden="true" />
                    </div>

                    <h1 className="text-3xl font-bold text-[#111827]">
                        Reset Password
                    </h1>

                    <p className="mt-3 text-sm leading-6 text-gray-500">
                        Create a new password for your EcoPool account.
                    </p>
                </div>

                {!token && !success ? (
                    <div className="mt-8 rounded-xl border border-red-200 bg-red-50 p-6 text-center" role="alert">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
                            <AlertCircle className="icon-lg" aria-hidden="true" />
                        </div>

                        <h2 className="font-semibold text-red-800">
                            Invalid Password Reset Link
                        </h2>

                        <p className="mt-2 text-sm text-red-700">
                            This reset link is missing a valid token. Please request a new password reset email.
                        </p>

                        <Link
                            to="/forgot-password"
                            className="mt-5 inline-block rounded-full bg-[#00a843] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#008f39]"
                        >
                            Request New Reset Link
                        </Link>
                    </div>
                ) : !success ? (
                    <form onSubmit={handleSubmit} className="mt-8 space-y-6">

                        {/* New Password */}
                        <div>
                            <label
                                htmlFor="newPassword"
                                className="mb-2 block font-semibold text-[#111827]"
                            >
                                New Password *
                            </label>

                            <div className="flex items-center rounded-xl border border-gray-300 px-4 focus-within:border-[#00a843] focus-within:ring-2 focus-within:ring-[#00a843]/10">
                                <input
                                    id="newPassword"
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Enter new password"
                                    required
                                    className="w-full bg-transparent py-4 outline-none"
                                />

                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? "Hide new password" : "Show new password"}
                                    title={showPassword ? "Hide new password" : "Show new password"}
                                    className="icon-btn text-gray-500 hover:text-[#008b4a]"
                                >
                                    {showPassword ? (
                                        <EyeOff className="icon-md" aria-hidden="true" />
                                    ) : (
                                        <Eye className="icon-md" aria-hidden="true" />
                                    )}
                                </button>
                            </div>

                            <p className="mt-2 text-xs text-gray-500">
                                Password must contain at least 8 characters.
                            </p>
                        </div>

                        {/* Confirm Password */}
                        <div>
                            <label
                                htmlFor="confirmNewPassword"
                                className="mb-2 block font-semibold text-[#111827]"
                            >
                                Confirm New Password *
                            </label>

                            <div className="flex items-center rounded-xl border border-gray-300 px-4 focus-within:border-[#00a843] focus-within:ring-2 focus-within:ring-[#00a843]/10">
                                <input
                                    id="confirmNewPassword"
                                    type={showConfirmPassword ? "text" : "password"}
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="Confirm new password"
                                    required
                                    className="w-full bg-transparent py-4 outline-none"
                                />

                                <button
                                    type="button"
                                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                    aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                                    title={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                                    className="icon-btn text-gray-500 hover:text-[#008b4a]"
                                >
                                    {showConfirmPassword ? (
                                        <EyeOff className="icon-md" aria-hidden="true" />
                                    ) : (
                                        <Eye className="icon-md" aria-hidden="true" />
                                    )}
                                </button>
                            </div>
                        </div>

                        {/* Error */}
                        {error && (
                            <p className="icon-inline w-full rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600" role="alert">
                                <AlertCircle className="icon-sm flex-shrink-0" aria-hidden="true" />
                                <span>{error}</span>
                            </p>
                        )}

                        {/* Submit */}
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full rounded-full bg-[#00a843] py-4 font-bold text-white shadow-md transition hover:bg-[#008f39] disabled:opacity-50"
                        >
                            {loading ? "Resetting..." : "Reset Password"}
                        </button>

                    </form>
                ) : (
                    <div className="mt-8 rounded-xl border border-green-200 bg-green-50 p-5 text-center">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-[#00a843]">
                            <CheckCircle className="icon-lg" aria-hidden="true" />
                        </div>

                        <h2 className="font-semibold text-green-800">
                            Password Reset Successful!
                        </h2>

                        <p className="mt-2 text-sm text-green-700">
                            {successMessage || "Your password has been updated. Redirecting to login..."}
                        </p>

                        <Link
                            to="/login"
                            state={{
                                successMessage:
                                    successMessage ||
                                    "Password reset successful! You can now log in with your new password."
                            }}
                            className="mt-5 inline-block font-semibold text-[#008b4a] hover:underline"
                        >
                            Continue to Login
                        </Link>
                    </div>
                )}

                {!success && (
                    <div className="mt-8 text-center">
                        <Link
                            to="/login"
                            className="icon-inline font-semibold text-[#008b4a] hover:underline"
                        >
                            <ArrowLeft className="icon-sm" aria-hidden="true" />
                            <span>Back to Login</span>
                        </Link>
                    </div>
                )}

            </div>
        </div>
    );
}
