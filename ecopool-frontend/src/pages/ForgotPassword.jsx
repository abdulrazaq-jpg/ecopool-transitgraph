
import { useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { AlertCircle, ArrowLeft, CheckCircle, Mail, Zap } from "lucide-react";

const API_URL = "http://localhost:8000";

export default function ForgotPassword() {
    const [email, setEmail] = useState("");
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();

        setError("");
        setMessage("");

        if (!email.trim()) {
            setError("Please enter your email address.");
            return;
        }

        try {
            setLoading(true);

            const response = await axios.post(
                `${API_URL}/api/auth/forgot-password`,
                {
                    email: email.trim()
                }
            );

            setSubmitted(true);
            setMessage(
                response.data.message ||
                "If an account exists with this email, password reset instructions have been sent."
            );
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
                    "Unable to process password reset request. Please try again."
                );
            }
        } finally {
            setLoading(false);
        }
    };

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

                {/* Icon */}
                <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#e8f9ee] text-[#00a843]">
                    <Mail className="icon-xl" aria-hidden="true" />
                </div>

                {/* Heading */}
                <div className="text-center">
                    <h1 className="text-3xl font-bold text-[#111827]">
                        Forgot Password?
                    </h1>

                    <p className="mt-3 text-sm leading-6 text-gray-500">
                        No worries! Enter your registered email address
                        and we'll help you reset your password.
                    </p>
                </div>

                {/* Form */}
                {!submitted ? (
                    <form onSubmit={handleSubmit} className="mt-8 space-y-6">

                        <div>
                            <label
                                htmlFor="email"
                                className="mb-2 block font-semibold text-[#111827]"
                            >
                                Email Address *
                            </label>

                            <div className="flex items-center rounded-xl border border-gray-300 px-4 transition focus-within:border-[#00a843] focus-within:ring-2 focus-within:ring-[#00a843]/10">
                                <Mail className="icon-md text-gray-400" aria-hidden="true" />

                                <input
                                    id="email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@university.edu"
                                    required
                                    className="w-full bg-transparent px-3 py-4 outline-none placeholder:text-gray-400"
                                />
                            </div>
                        </div>

                        {error && (
                            <p className="icon-inline rounded-lg bg-red-50 px-4 py-3 text-sm text-red-600 w-full" role="alert">
                                <AlertCircle className="icon-sm flex-shrink-0" aria-hidden="true" />
                                <span>{error}</span>
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full rounded-full bg-[#00a843] py-4 font-bold text-white shadow-md transition hover:bg-[#008f39] disabled:opacity-50"
                        >
                            {loading ? "Sending..." : "Send Reset Link"}
                        </button>
                    </form>
                ) : (
                    <div className="mt-8 rounded-xl border border-green-200 bg-green-50 p-5 text-center">
                        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-[#00a843]">
                            <CheckCircle className="icon-lg" aria-hidden="true" />
                        </div>

                        <p className="font-semibold text-green-800">
                            Request Submitted
                        </p>

                        <p className="mt-2 text-sm text-green-700">
                            {message}
                        </p>
                    </div>
                )}

                {/* Back to Login */}
                <div className="mt-8 text-center">
                    <Link
                        to="/login"
                        className="icon-inline font-semibold text-[#008b4a] hover:underline"
                    >
                        <ArrowLeft className="icon-sm" aria-hidden="true" />
                        <span>Back to Login</span>
                    </Link>
                </div>

            </div>
        </div>
    );
}
