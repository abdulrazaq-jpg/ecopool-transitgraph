
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import {
    Bell,
    Ban,
    CarFront,
    CheckCircle,
    XCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const API_URL = "http://localhost:8000";

const Notifications = () => {
    const navigate = useNavigate();
    const { user, logout } = useAuth();

    const dashboardPath =
        user?.accountType === "Faculty"
            ? "/faculty-dashboard"
            : "/student-dashboard";

    const [notifications, setNotifications] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [actionLoading, setActionLoading] = useState("");

    // GET AUTH TOKEN
    const getToken = () => {
        return (
            localStorage.getItem("token") ||
            sessionStorage.getItem("token")
        );
    };

    // COMMON AUTH HEADERS
    const getHeaders = () => ({
        Authorization: `Bearer ${getToken()}`
    });

    // FETCH NOTIFICATIONS FROM BACKEND
    const fetchNotifications = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await axios.get(
                `${API_URL}/api/notifications`,
                {
                    headers: getHeaders()
                }
            );

            if (response.data.success) {
                setNotifications(response.data.notifications || []);
            }

        } catch (error) {
            console.error("FETCH NOTIFICATIONS ERROR:", error);
            console.error("SERVER RESPONSE:", error.response?.data);

            if (error.response?.status === 401) {
                logout();
                navigate("/login");
                return;
            }

            setError(
                error.response?.data?.message ||
                error.message ||
                "Unable to fetch notifications."
            );

        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchNotifications();
    }, []);

    // UNREAD COUNT
    const unreadCount = notifications.filter(
        (notification) => !notification.isRead
    ).length;

    // MARK ONE NOTIFICATION AS READ
    const markAsRead = async (id) => {
        try {
            setActionLoading(id);

            const response = await axios.patch(
                `${API_URL}/api/notifications/${id}/read`,
                {},
                {
                    headers: getHeaders()
                }
            );

            if (response.data.success) {
                setNotifications((prev) =>
                    prev.map((notification) =>
                        notification._id === id
                            ? { ...notification, isRead: true }
                            : notification
                    )
                );
            }

        } catch (error) {
            console.error("MARK AS READ ERROR:", error);

            if (error.response?.status === 401) {
                logout();
                navigate("/login");
                return;
            }

            if (error.response?.status === 404) {
                await fetchNotifications();
                return;
            }

            alert(
                error.response?.data?.message ||
                "Unable to mark notification as read."
            );

        } finally {
            setActionLoading("");
        }
    };

    // MARK ALL NOTIFICATIONS AS READ
    const markAllAsRead = async () => {
        try {
            setActionLoading("all");

            const response = await axios.patch(
                `${API_URL}/api/notifications/read-all`,
                {},
                {
                    headers: getHeaders()
                }
            );

            if (response.data.success) {
                setNotifications((prev) =>
                    prev.map((notification) => ({
                        ...notification,
                        isRead: true
                    }))
                );
            }

        } catch (error) {
            console.error("MARK ALL AS READ ERROR:", error);

            if (error.response?.status === 401) {
                logout();
                navigate("/login");
                return;
            }

            alert(
                error.response?.data?.message ||
                "Unable to mark all notifications as read."
            );

        } finally {
            setActionLoading("");
        }
    };

    // DELETE NOTIFICATION
    const deleteNotification = async (id) => {
        try {
            setActionLoading(id);

            const response = await axios.delete(
                `${API_URL}/api/notifications/${id}`,
                {
                    headers: getHeaders()
                }
            );

            if (response.data.success) {
                setNotifications((prev) =>
                    prev.filter(
                        (notification) => notification._id !== id
                    )
                );
            }

        } catch (error) {
            console.error("DELETE NOTIFICATION ERROR:", error);

            if (error.response?.status === 401) {
                logout();
                navigate("/login");
                return;
            }

            if (error.response?.status === 404) {
                setNotifications((prev) =>
                    prev.filter(
                        (notification) => notification._id !== id
                    )
                );
                return;
            }

            alert(
                error.response?.data?.message ||
                "Unable to delete notification."
            );

        } finally {
            setActionLoading("");
        }
    };

    // VIEW RELATED RIDE
    const viewRide = async (notification) => {
        if (!notification.isRead) {
            await markAsRead(notification._id);
        }

        if (notification.ride?._id) {
            navigate(`/ride/${notification.ride._id}`);
        } else {
            alert("Related ride is no longer available.");
        }
    };

    // VIEW RIDE REQUEST
    const viewRequest = async (notification) => {
        if (!notification.isRead) {
            await markAsRead(notification._id);
        }

        if (notification.rideRequest) {
            navigate("/ride-requests", {
                state: {
                    rideId: notification.ride?._id,
                    requestId: notification.rideRequest
                }
            });
        } else {
            alert("Related ride request is not available.");
        }
    };

    // FORMAT DATE
    const formatDate = (value) => {
        if (!value) return "Not available";

        return new Date(value).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
        });
    };

    const formatTime = (value) => {
        if (!value) return "";

        return new Date(value).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit"
        });
    };

    // LOGOUT
    const handleLogout = () => {
        logout();
        navigate("/login");
    };

    const isCancelledRequestNotification = (notification) => {
        return (
            notification.type === "REQUEST_CANCELLED" ||
            (notification.type === "RIDE_REQUEST" &&
                notification.title === "Ride Request Cancelled")
        );
    };

    // STATUS STYLE
    const getStatusStyle = (notification) => {
        if (isCancelledRequestNotification(notification)) {
            return "bg-gray-100 text-gray-700";
        }

        switch (notification.type) {
            case "REQUEST_ACCEPTED":
                return "bg-green-100 text-green-700";

            case "REQUEST_REJECTED":
                return "bg-red-100 text-red-700";

            case "RIDE_CANCELLED":
                return "bg-red-100 text-red-700";

            case "RIDE_REQUEST":
                return "bg-blue-100 text-blue-700";

            default:
                return "bg-gray-100 text-gray-700";
        }
    };

    const getBadgeLabel = (notification) => {
        if (isCancelledRequestNotification(notification)) {
            return "Cancelled";
        }

        switch (notification.type) {
            case "RIDE_REQUEST":
                return "Request";
            case "REQUEST_ACCEPTED":
                return "Accepted";
            case "REQUEST_REJECTED":
                return "Rejected";
            case "RIDE_CANCELLED":
                return "Cancelled";
            default:
                return "Update";
        }
    };

    // LOADING STATE
    if (loading) {
        return (
            <div className="min-h-screen bg-[#effcf4] flex items-center justify-center">
                <p className="text-lg font-semibold text-green-700">
                    Loading notifications...
                </p>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#effcf4]">

            {/* Navbar */}
            <nav className="bg-white shadow-sm px-6 md:px-10 py-4 flex justify-between items-center">

                <Link to="/" className="text-2xl font-bold text-green-700">
                    EcoPool
                </Link>

                <div className="flex items-center gap-5">
                    <Link
                        to={dashboardPath}
                        className="text-sm font-semibold text-gray-600 hover:text-green-700"
                    >
                        Dashboard
                    </Link>

                    <Link
                        to="/profile"
                        className="text-sm font-semibold text-gray-600 hover:text-green-700"
                    >
                        My Profile
                    </Link>

                    <button
                        type="button"
                        onClick={handleLogout}
                        className="text-sm font-semibold text-red-500 hover:text-red-700 cursor-pointer"
                    >
                        Logout
                    </button>
                </div>
            </nav>

            <main className="max-w-5xl mx-auto px-5 md:px-8 py-10">

                {/* Heading */}
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">

                    <div>
                        <h1 className="text-3xl font-bold text-gray-800 icon-inline">
                            <Bell className="icon-lg text-green-700" aria-hidden="true" />
                            <span>Notifications</span>
                        </h1>

                        <p className="text-gray-500 mt-2">
                            Stay updated about your rides and requests.
                        </p>

                        <p className="text-sm text-green-700 font-semibold mt-2">
                            {unreadCount} unread notifications
                        </p>
                    </div>

                    {unreadCount > 0 && (
                        <button
                            onClick={markAllAsRead}
                            disabled={actionLoading === "all"}
                            className="bg-green-600 text-white px-5 py-3 rounded-lg font-semibold hover:bg-green-700 transition disabled:opacity-50"
                        >
                            {actionLoading === "all"
                                ? "Updating..."
                                : "Mark All as Read"}
                        </button>
                    )}
                </div>

                {/* ERROR MESSAGE */}
                {error && (
                    <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-6">
                        {error}

                        <button
                            onClick={fetchNotifications}
                            className="block mt-2 font-semibold underline"
                        >
                            Try Again
                        </button>
                    </div>
                )}

                {/* Notifications List */}
                <div className="bg-white rounded-2xl shadow-sm p-5 md:p-7">

                    {notifications.length > 0 ? (
                        <div className="space-y-4">

                            {notifications.map((notification) => (
                                <div
                                    key={notification._id}
                                    className={`border rounded-xl p-5 transition ${
                                        notification.isRead
                                            ? "border-gray-100 bg-white"
                                            : "border-green-200 bg-green-50"
                                    }`}
                                >

                                    <div className="flex flex-col sm:flex-row justify-between gap-4">

                                        <div className="flex gap-4">

                                            <div className="pt-0.5" aria-hidden="true">
                                                {notification.type === "REQUEST_ACCEPTED" ? (
                                                    <CheckCircle className="icon-lg text-green-600" />
                                                ) : notification.type === "REQUEST_REJECTED" ? (
                                                    <XCircle className="icon-lg text-red-600" />
                                                ) : notification.type === "RIDE_CANCELLED" ||
                                                  isCancelledRequestNotification(notification) ? (
                                                    <Ban className="icon-lg text-gray-600" />
                                                ) : (
                                                    <CarFront className="icon-lg text-green-700" />
                                                )}
                                            </div>

                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">

                                                    <h3 className="font-bold text-gray-800">
                                                        {notification.title}
                                                    </h3>

                                                    <span
                                                        className={`text-xs px-3 py-1 rounded-full font-semibold ${getStatusStyle(
                                                            notification
                                                        )}`}
                                                    >
                                                        {getBadgeLabel(notification)}
                                                    </span>

                                                    {!notification.isRead && (
                                                        <span className="w-2 h-2 bg-green-600 rounded-full" />
                                                    )}
                                                </div>

                                                <p className="text-sm text-gray-600 mt-2">
                                                    {notification.message}
                                                </p>

                                                <p className="text-xs text-gray-400 mt-3">
                                                    {formatDate(notification.createdAt)}
                                                    {" · "}
                                                    {formatTime(notification.createdAt)}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex sm:flex-col gap-3 sm:items-end">

                                            {(notification.type === "RIDE_REQUEST" ||
                                                notification.type === "REQUEST_CANCELLED") &&
                                                notification.rideRequest && (
                                                <button
                                                    onClick={() => viewRequest(notification)}
                                                    className="text-sm font-semibold text-blue-700 hover:underline"
                                                >
                                                    View Request →
                                                </button>
                                            )}

                                            <button
                                                onClick={() => viewRide(notification)}
                                                className="text-sm font-semibold text-green-700 hover:underline"
                                            >
                                                View Ride →
                                            </button>

                                            {!notification.isRead && (
                                                <button
                                                    onClick={() => markAsRead(notification._id)}
                                                    disabled={actionLoading === notification._id}
                                                    className="text-sm text-gray-500 hover:text-green-700"
                                                >
                                                    Mark as Read
                                                </button>
                                            )}

                                            <button
                                                onClick={() => deleteNotification(notification._id)}
                                                disabled={actionLoading === notification._id}
                                                className="text-sm text-red-500 hover:text-red-700"
                                            >
                                                Delete
                                            </button>

                                        </div>
                                    </div>
                                </div>
                            ))}

                        </div>
                    ) : (
                        <div className="text-center py-16">
                            <div className="flex justify-center">
                                <Bell className="icon-xl text-green-700" aria-hidden="true" />
                            </div>

                            <h2 className="text-xl font-bold text-gray-800 mt-4">
                                No Notifications
                            </h2>

                            <p className="text-gray-500 mt-2">
                                You're all caught up! No notifications available.
                            </p>
                        </div>
                    )}

                </div>

                {/* Back Button */}
                <div className="mt-6">
                    <Link
                        to="/"
                        className="inline-block text-green-700 font-semibold hover:underline"
                    >
                        ← Back to Home
                    </Link>
                </div>

            </main>

            {/* Footer */}
            <footer className="text-center py-6 text-sm text-gray-500">
                © 2026 EcoPool. Travel Together, Travel Better.
            </footer>

        </div>
    );
};

export default Notifications;
