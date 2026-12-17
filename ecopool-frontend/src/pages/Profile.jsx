import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import axios from "axios";
import { Eye, EyeOff } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { API_URL } from "../config/api";

export default function Profile() {
    const fileInputRef = useRef(null);
    const licenseInputRef = useRef(null);

    const { user, logout, updateUser } = useAuth();
    const navigate = useNavigate();

    // ==========================================
    // PROFILE STATE
    // ==========================================

    const [profile, setProfile] = useState({
        fullName: user?.fullName || "",
        email: user?.email || "",
        institutionalId: user?.institutionalId || "",
        accountType: user?.accountType || "Student",
        phone: user?.contactNumber || "",
        department: user?.department || "",
        profilePhoto: user?.profilePhoto || null,
    });

    const [profilePhotoFile, setProfilePhotoFile] = useState(null);
    const [photoPreviewUrl, setPhotoPreviewUrl] = useState(null);
    const [isEditing, setIsEditing] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);
    const [message, setMessage] = useState("");
    const [profileError, setProfileError] = useState("");

    // ==========================================
    // PASSWORD MANAGEMENT STATE
    // ==========================================

    const [passwordForm, setPasswordForm] = useState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
    });
    const [changingPassword, setChangingPassword] = useState(false);
    const [passwordMessage, setPasswordMessage] = useState("");
    const [passwordError, setPasswordError] = useState("");
    const [showPasswords, setShowPasswords] = useState({
        current: false,
        new: false,
        confirm: false,
    });

    const togglePasswordVisibility = (field) => {
        setShowPasswords((prev) => ({
            ...prev,
            [field]: !prev[field],
        }));
    };

    // ==========================================
    // DRIVING LICENSE STATE
    // ==========================================

    const [license, setLicense] = useState(null);
    const [licenseFile, setLicenseFile] = useState(null);
    const [licensePreview, setLicensePreview] = useState(null);

    const [licenseLoading, setLicenseLoading] = useState(true);
    const [licenseUploading, setLicenseUploading] = useState(false);

    const [licenseMessage, setLicenseMessage] = useState("");
    const [licenseError, setLicenseError] = useState("");

    // ==========================================
    // AUTHENTICATION TOKEN
    // ==========================================

    const getToken = () => {
        return (
            localStorage.getItem("token") ||
            sessionStorage.getItem("token")
        );
    };

    // ==========================================
    // DASHBOARD PATH
    // ==========================================

    const dashboardPath =
        profile.accountType.toLowerCase() === "faculty"
            ? "/faculty-dashboard"
            : "/student-dashboard";

    // ==========================================
    // FETCH EXISTING LICENSE INFORMATION
    // ==========================================

    useEffect(() => {
        const fetchLicense = async () => {
            const token = getToken();

            if (!token) {
                setLicenseLoading(false);
                return;
            }

            try {
                const response = await axios.get(
                    `${API_URL}/api/licenses/me`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                setLicense(response.data.license);

            } catch (error) {

                if (error.response?.status === 404) {
                    // User has not submitted a license yet.
                    setLicense(null);
                } else {
                    setLicenseError(
                        error.response?.data?.message ||
                        "Unable to fetch driving license information."
                    );
                }

            } finally {
                setLicenseLoading(false);
            }
        };

        fetchLicense();
    }, []);

    // Cleanup photo preview URL
    useEffect(() => {
        return () => {
            if (photoPreviewUrl) {
                URL.revokeObjectURL(photoPreviewUrl);
            }
        };
    }, [photoPreviewUrl]);

    // ==========================================
    // CLEANUP LICENSE PREVIEW URL
    // ==========================================

    useEffect(() => {
        return () => {
            if (licensePreview) {
                URL.revokeObjectURL(licensePreview);
            }
        };
    }, [licensePreview]);

    // ==========================================
    // PROFILE INPUT HANDLING
    // ==========================================

    const handleChange = (e) => {
        const { name, value } = e.target;

        setProfile((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    // ==========================================
    // PROFILE PHOTO SELECTION
    // ==========================================

    const handlePhotoChange = (e) => {
        const file = e.target.files[0];

        if (!file) return;

        const allowedTypes = ["image/jpeg", "image/png"];

        if (!allowedTypes.includes(file.type)) {
            setProfileError("Please select a valid JPG, JPEG or PNG image.");
            e.target.value = "";
            return;
        }

        if (file.size > 4 * 1024 * 1024) {
            setProfileError("Image size should not exceed 4 MB.");
            e.target.value = "";
            return;
        }

        if (photoPreviewUrl) {
            URL.revokeObjectURL(photoPreviewUrl);
        }

        const imageUrl = URL.createObjectURL(file);

        setProfilePhotoFile(file);
        setPhotoPreviewUrl(imageUrl);
        setProfile((prev) => ({
            ...(isEditing
                ? prev
                : {
                    fullName: user?.fullName || "",
                    email: user?.email || "",
                    institutionalId: user?.institutionalId || "",
                    accountType: user?.accountType || "Student",
                    phone: user?.contactNumber || "",
                    department: user?.department || "",
                    profilePhoto: user?.profilePhoto || null,
                }),
            profilePhoto: imageUrl,
        }));

        if (!isEditing) {
            setIsEditing(true);
        }

        setMessage("");
        setProfileError("");
    };

    // ==========================================
    // PROFILE FORM SUBMISSION
    // ==========================================

    const handleSave = async (e) => {
        e.preventDefault();
        setMessage("");
        setProfileError("");

        const trimmedName = profile.fullName.trim();
        const trimmedPhone = profile.phone.trim();
        const trimmedDepartment = profile.department.trim();

        if (!trimmedName || trimmedName.length < 2) {
            setProfileError("Full name must contain at least 2 characters.");
            return;
        }

        if (!/^[6-9]\d{9}$/.test(trimmedPhone)) {
            setProfileError("Please enter a valid 10-digit Indian mobile number.");
            return;
        }

        const token = getToken();

        if (!token) {
            setProfileError("Your session has expired. Please log in again.");
            navigate("/login");
            return;
        }

        try {
            setSavingProfile(true);

            let requestPayload;

            if (profilePhotoFile) {
                const formData = new FormData();
                formData.append("fullName", trimmedName);
                formData.append("contactNumber", trimmedPhone);
                formData.append("department", trimmedDepartment);
                formData.append("profilePhoto", profilePhotoFile);
                requestPayload = formData;
            } else {
                requestPayload = {
                    fullName: trimmedName,
                    contactNumber: trimmedPhone,
                    department: trimmedDepartment,
                };
            }

            const response = await axios.put(
                `${API_URL}/api/auth/profile`,
                requestPayload,
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            if (response.data.success) {
                const updatedUser = response.data.user;
                updateUser(updatedUser);

                setProfile({
                    fullName: updatedUser.fullName || "",
                    email: updatedUser.email || "",
                    institutionalId: updatedUser.institutionalId || "",
                    accountType: updatedUser.accountType || "Student",
                    phone: updatedUser.contactNumber || "",
                    department: updatedUser.department || "",
                    profilePhoto: updatedUser.profilePhoto || null,
                });

                setProfilePhotoFile(null);
                if (photoPreviewUrl) {
                    URL.revokeObjectURL(photoPreviewUrl);
                    setPhotoPreviewUrl(null);
                }
                if (fileInputRef.current) {
                    fileInputRef.current.value = "";
                }

                setIsEditing(false);
                setMessage(
                    response.data.message || "Profile updated successfully!"
                );
            }
        } catch (err) {
            const responseData = err.response?.data;

            if (err.response?.status === 401) {
                logout();
                navigate("/login");
                return;
            }

            if (responseData?.errors?.length) {
                setProfileError(
                    responseData.errors.map((item) => item.msg).join(" ")
                );
            } else {
                setProfileError(
                    responseData?.message ||
                    "Failed to update profile. Please try again."
                );
            }
        } finally {
            setSavingProfile(false);
        }
    };

    // ==========================================
    // CANCEL PROFILE EDITING
    // ==========================================

    const handleCancel = () => {
        if (photoPreviewUrl) {
            URL.revokeObjectURL(photoPreviewUrl);
            setPhotoPreviewUrl(null);
        }
        setProfilePhotoFile(null);
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }

        setProfile({
            fullName: user?.fullName || "",
            email: user?.email || "",
            institutionalId: user?.institutionalId || "",
            accountType: user?.accountType || "Student",
            phone: user?.contactNumber || "",
            department: user?.department || "",
            profilePhoto: user?.profilePhoto || null,
        });

        setIsEditing(false);
        setMessage("");
        setProfileError("");
    };

    // ==========================================
    // CHANGE PASSWORD
    // ==========================================

    const handlePasswordChange = (e) => {
        const { name, value } = e.target;

        setPasswordForm((prev) => ({
            ...prev,
            [name]: value,
        }));
        setPasswordMessage("");
        setPasswordError("");
    };

    const handleChangePasswordSubmit = async (e) => {
        e.preventDefault();
        setPasswordMessage("");
        setPasswordError("");

        const { currentPassword, newPassword, confirmPassword } = passwordForm;

        if (!currentPassword || !newPassword || !confirmPassword) {
            setPasswordError("Please fill in all password fields.");
            return;
        }

        if (newPassword.length < 8) {
            setPasswordError("New password must contain at least 8 characters.");
            return;
        }

        if (newPassword !== confirmPassword) {
            setPasswordError("New passwords do not match.");
            return;
        }

        if (currentPassword === newPassword) {
            setPasswordError("New password must be different from your current password.");
            return;
        }

        const token = getToken();

        if (!token) {
            setPasswordError("Your session has expired. Please log in again.");
            navigate("/login");
            return;
        }

        try {
            setChangingPassword(true);

            const response = await axios.put(
                `${API_URL}/api/auth/change-password`,
                {
                    currentPassword,
                    newPassword,
                    confirmPassword,
                },
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            if (response.data.success) {
                setPasswordMessage(
                    response.data.message || "Password changed successfully!"
                );
                setPasswordForm({
                    currentPassword: "",
                    newPassword: "",
                    confirmPassword: "",
                });
                setShowPasswords({
                    current: false,
                    new: false,
                    confirm: false,
                });
            }
        } catch (err) {
            const responseData = err.response?.data;

            if (err.response?.status === 401) {
                logout();
                navigate("/login");
                return;
            }

            if (responseData?.errors?.length) {
                setPasswordError(
                    responseData.errors.map((item) => item.msg).join(" ")
                );
            } else {
                setPasswordError(
                    responseData?.message ||
                    "Failed to change password. Please try again."
                );
            }
        } finally {
            setChangingPassword(false);
        }
    };

    // ==========================================
    // SELECT DRIVING LICENSE IMAGE
    // ==========================================

    const handleLicenseChange = (e) => {
        const file = e.target.files[0];

        if (!file) return;

        setLicenseMessage("");
        setLicenseError("");

        const allowedTypes = [
            "image/jpeg",
            "image/png"
        ];

        if (!allowedTypes.includes(file.type)) {
            setLicenseError(
                "Invalid file. Only JPG, JPEG and PNG images are allowed."
            );

            e.target.value = "";
            return;
        }

        if (file.size > 4 * 1024 * 1024) {
             setLicenseError(
                "File size must not exceed 4 MB."
            );

             e.target.value = "";
            return;
        }

        setLicenseFile(file);

        setLicensePreview(URL.createObjectURL(file));
    };

    // ==========================================
    // UPLOAD / REPLACE DRIVING LICENSE
    // ==========================================

    const handleLicenseUpload = async () => {
        if (!licenseFile) {
            setLicenseError("Please select a driving license image.");
            return;
        }

        const token = getToken();

        if (!token) {
            setLicenseError("Your session has expired. Please log in again.");
            return;
        }

        try {
            setLicenseUploading(true);
            setLicenseError("");
            setLicenseMessage("");

            const formData = new FormData();

            // IMPORTANT: Field name must match upload.single("license")
            formData.append("license", licenseFile);

            const response = await axios.post(
                `${API_URL}/api/licenses/upload`,
                formData,
                {
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            setLicense(response.data.license);

            setLicenseMessage(response.data.message);

            setLicenseFile(null);
            setLicensePreview(null);

            if (licenseInputRef.current) {
                licenseInputRef.current.value = "";
            }

        } catch (error) {

            setLicenseError(
                error.response?.data?.message ||
                "Driving license upload failed. Please try again."
            );

        } finally {
            setLicenseUploading(false);
        }
    };

    // ==========================================
    // LOGOUT
    // ==========================================

    const handleLogout = () => {
        logout();
        navigate("/login");
    };

    const displayedProfile = isEditing
        ? profile
        : {
            fullName: user?.fullName || profile.fullName || "",
            email: user?.email || profile.email || "",
            institutionalId: user?.institutionalId || profile.institutionalId || "",
            accountType: user?.accountType || profile.accountType || "Student",
            phone: user?.contactNumber || profile.phone || "",
            department: user?.department || profile.department || "",
            profilePhoto: user?.profilePhoto || profile.profilePhoto || null,
        };

    // ==========================================
    // PROFILE INITIALS
    // ==========================================

    const initials = displayedProfile.fullName
        ? displayedProfile.fullName.charAt(0).toUpperCase()
        : "U";

    // ==========================================
    // UI
    // ==========================================

    return (
        <div className="min-h-screen bg-green-50">

            {/* NAVBAR */}
            <nav className="bg-white shadow-sm px-6 md:px-10 py-4 flex justify-between items-center">

                <Link to="/" className="flex items-center gap-2">

                    <div className="w-10 h-10 bg-green-600 rounded-xl flex items-center justify-center">

                        <svg
                            className="w-6 h-6 text-white"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                            strokeWidth="2"
                        >
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M13 10V3L4 14h7v7l9-11h-7z"
                            />
                        </svg>

                    </div>

                    <span className="text-2xl font-bold text-gray-900">
                        Eco<span className="text-green-600">Pool</span>
                    </span>

                </Link>

                <div className="flex items-center gap-5">

                    <Link
                        to={dashboardPath}
                        className="text-sm font-semibold text-gray-600 hover:text-green-700"
                    >
                        Dashboard
                    </Link>

                    <button
                        type="button"
                        onClick={handleLogout}
                        className="text-sm font-semibold text-red-500 hover:text-red-700"
                    >
                        Logout
                    </button>

                </div>

            </nav>

            {/* MAIN CONTENT */}
            <main className="max-w-5xl mx-auto px-5 py-10">

                {/* PAGE HEADING */}
                <div className="mb-8">

                    <p className="text-green-700 font-semibold text-sm uppercase tracking-wide">
                        Account Settings
                    </p>

                    <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mt-2">
                        My Profile
                    </h1>

                    <p className="text-gray-600 mt-2">
                        View and manage your personal information.
                    </p>

                </div>

                {/* PROFILE CARD */}
                <div className="bg-white rounded-3xl shadow-sm border border-green-100 overflow-hidden">

                    {/* PROFILE HEADER */}
                    <div className="bg-gradient-to-r from-green-100 to-green-50 p-7 md:p-10">

                        <div className="flex flex-col sm:flex-row items-center gap-6">

                            {/* PROFILE PHOTO */}
                            <div className="relative">

                                <div className="w-28 h-28 rounded-full bg-green-600 border-4 border-white shadow-md flex items-center justify-center overflow-hidden">

                                    {displayedProfile.profilePhoto ? (

                                        <img
                                            src={displayedProfile.profilePhoto}
                                            alt="Profile"
                                            className="w-full h-full object-cover"
                                        />

                                    ) : (

                                        <span className="text-4xl font-bold text-white">
                                            {initials}
                                        </span>

                                    )}

                                </div>

                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current.click()}
                                    className="absolute bottom-0 right-0 bg-white border border-green-200 rounded-full p-2 shadow hover:bg-green-50"
                                    title="Upload profile photo"
                                >

                                    <svg
                                        className="w-5 h-5 text-green-700"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24"
                                        strokeWidth="2"
                                    >
                                        <path
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d="M3 7h3l2-3h8l2 3h3v13H3V7z"
                                        />
                                        <circle cx="12" cy="13" r="3" />
                                    </svg>

                                </button>

                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handlePhotoChange}
                                    className="hidden"
                                />

                            </div>

                            {/* USER DETAILS */}
                            <div className="text-center sm:text-left">

                                <h2 className="text-2xl font-bold text-gray-900">
                                    {displayedProfile.fullName || "Your Name"}
                                </h2>

                                <p className="text-gray-600 mt-1">
                                    {displayedProfile.email || "Your email address"}
                                </p>

                                <span className="inline-block mt-3 px-4 py-1.5 bg-green-600 text-white text-xs font-semibold rounded-full">
                                    {displayedProfile.accountType}
                                </span>

                                <p className="text-xs text-gray-500 mt-2">
                                    Upload an image up to 4 MB.
                                </p>

                            </div>

                        </div>

                    </div>

                    {/* PROFILE FORM */}
                    <form onSubmit={handleSave} className="p-6 md:p-10">

                        {/* PERSONAL INFORMATION */}
                        <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 mb-6">

                            <div>

                                <h3 className="text-xl font-bold text-gray-900">
                                    Personal Information
                                </h3>

                                <p className="text-sm text-gray-500 mt-1">
                                    Your basic personal details.
                                </p>

                            </div>

                            {!isEditing && (

                                <button
                                    type="button"
                                    onClick={() => {
                                        setProfile({
                                            fullName: user?.fullName || "",
                                            email: user?.email || "",
                                            institutionalId: user?.institutionalId || "",
                                            accountType: user?.accountType || "Student",
                                            phone: user?.contactNumber || "",
                                            department: user?.department || "",
                                            profilePhoto: user?.profilePhoto || null,
                                        });
                                        setIsEditing(true);
                                        setMessage("");
                                        setProfileError("");
                                    }}
                                    className="px-5 py-2.5 bg-green-700 text-white rounded-xl font-semibold hover:bg-green-800 transition"
                                >
                                    Edit Profile
                                </button>

                            )}

                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                            {/* FULL NAME */}
                            <div>

                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Full Name
                                </label>

                                <input
                                    type="text"
                                    name="fullName"
                                    value={displayedProfile.fullName}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    placeholder="Enter your full name"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-300 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 disabled:bg-gray-50 disabled:text-gray-600"
                                />

                            </div>

                            {/* EMAIL */}
                            <div>

                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Email Address
                                </label>

                                <input
                                    type="email"
                                    name="email"
                                    value={displayedProfile.email}
                                    disabled
                                    placeholder="Your registered email"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-gray-50 text-gray-500 cursor-not-allowed"
                                />

                            </div>

                            {/* PHONE */}
                            <div>

                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Phone Number
                                </label>

                                <input
                                    type="tel"
                                    name="phone"
                                    value={displayedProfile.phone}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    placeholder="Enter your phone number"
                                    maxLength="10"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-300 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 disabled:bg-gray-50 disabled:text-gray-600"
                                />

                            </div>

                            {/* DEPARTMENT */}
                            <div>

                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Department
                                </label>

                                <input
                                    type="text"
                                    name="department"
                                    value={displayedProfile.department}
                                    onChange={handleChange}
                                    disabled={!isEditing}
                                    placeholder="Enter your department"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-300 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100 disabled:bg-gray-50 disabled:text-gray-600"
                                />

                            </div>

                        </div>

                        {/* INSTITUTIONAL INFORMATION */}
                        <div className="border-t border-gray-200 my-9"></div>

                        <div className="mb-6">

                            <h3 className="text-xl font-bold text-gray-900">
                                Institutional Information
                            </h3>

                            <p className="text-sm text-gray-500 mt-1">
                                Your registered institutional identity.
                            </p>

                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

                            {/* INSTITUTIONAL ID */}
                            <div>

                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Institutional ID
                                </label>

                                <input
                                    type="text"
                                    value={displayedProfile.institutionalId}
                                    disabled
                                    placeholder="Your institutional ID"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-gray-50 text-gray-500 cursor-not-allowed"
                                />

                                <p className="text-xs text-gray-400 mt-2">
                                    Institutional ID cannot be changed.
                                </p>

                            </div>

                            {/* ACCOUNT TYPE */}
                            <div>

                                <label className="block text-sm font-semibold text-gray-700 mb-2">
                                    Account Type
                                </label>

                                <input
                                    type="text"
                                    value={displayedProfile.accountType}
                                    disabled
                                    className="w-full px-4 py-3 rounded-xl border border-gray-300 bg-gray-50 text-gray-500 cursor-not-allowed"
                                />

                                <p className="text-xs text-gray-400 mt-2">
                                    Account type cannot be changed.
                                </p>

                            </div>

                        </div>

                        {/* MESSAGE */}
                        {message && (

                            <div className="mt-6 p-4 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800">
                                {message}
                            </div>

                        )}

                        {profileError && (

                            <div className="mt-6 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                                {profileError}
                            </div>

                        )}

                        {/* ACTION BUTTONS */}
                        {isEditing && (

                            <div className="flex flex-col sm:flex-row justify-end gap-3 mt-9">

                                <button
                                    type="button"
                                    onClick={handleCancel}
                                    disabled={savingProfile}
                                    className="px-6 py-3 rounded-xl border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 transition disabled:opacity-50"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    disabled={savingProfile}
                                    className="px-6 py-3 rounded-xl bg-green-700 text-white font-semibold hover:bg-green-800 transition disabled:bg-gray-400"
                                >
                                    {savingProfile ? "Saving..." : "Save Changes"}
                                </button>

                            </div>

                        )}

                    </form>

                </div>

                {/* ======================================
                    CHANGE PASSWORD SECTION
                ====================================== */}

                <div className="bg-white rounded-3xl shadow-sm border border-green-100 p-6 md:p-10 mt-8">

                    <div className="mb-6">

                        <p className="text-green-700 font-semibold text-sm uppercase tracking-wide">
                            Security
                        </p>

                        <h2 className="text-2xl font-bold text-gray-900 mt-2">
                            Change Password
                        </h2>

                        <p className="text-sm text-gray-500 mt-2">
                            Update your account password. Your new password must be at least 8 characters long.
                        </p>

                    </div>

                    <form onSubmit={handleChangePasswordSubmit} className="space-y-5">

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

                            <div>
                                <label
                                    htmlFor="currentPassword"
                                    className="block text-sm font-semibold text-gray-700 mb-2"
                                >
                                    Current Password
                                </label>

                                <div className="relative">
                                    <input
                                        id="currentPassword"
                                        type={showPasswords.current ? "text" : "password"}
                                        name="currentPassword"
                                        value={passwordForm.currentPassword}
                                        onChange={handlePasswordChange}
                                        placeholder="Enter current password"
                                        className="w-full px-4 py-3 pr-11 rounded-xl border border-gray-300 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => togglePasswordVisibility("current")}
                                        aria-label={showPasswords.current ? "Hide current password" : "Show current password"}
                                        title={showPasswords.current ? "Hide current password" : "Show current password"}
                                        className="icon-btn absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-green-700"
                                    >
                                        {showPasswords.current ? (
                                            <EyeOff className="icon-md" aria-hidden="true" />
                                        ) : (
                                            <Eye className="icon-md" aria-hidden="true" />
                                        )}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label
                                    htmlFor="newPassword"
                                    className="block text-sm font-semibold text-gray-700 mb-2"
                                >
                                    New Password
                                </label>

                                <div className="relative">
                                    <input
                                        id="newPassword"
                                        type={showPasswords.new ? "text" : "password"}
                                        name="newPassword"
                                        value={passwordForm.newPassword}
                                        onChange={handlePasswordChange}
                                        placeholder="At least 8 characters"
                                        className="w-full px-4 py-3 pr-11 rounded-xl border border-gray-300 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => togglePasswordVisibility("new")}
                                        aria-label={showPasswords.new ? "Hide new password" : "Show new password"}
                                        title={showPasswords.new ? "Hide new password" : "Show new password"}
                                        className="icon-btn absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-green-700"
                                    >
                                        {showPasswords.new ? (
                                            <EyeOff className="icon-md" aria-hidden="true" />
                                        ) : (
                                            <Eye className="icon-md" aria-hidden="true" />
                                        )}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label
                                    htmlFor="confirmPassword"
                                    className="block text-sm font-semibold text-gray-700 mb-2"
                                >
                                    Confirm New Password
                                </label>

                                <div className="relative">
                                    <input
                                        id="confirmPassword"
                                        type={showPasswords.confirm ? "text" : "password"}
                                        name="confirmPassword"
                                        value={passwordForm.confirmPassword}
                                        onChange={handlePasswordChange}
                                        placeholder="Re-enter new password"
                                        className="w-full px-4 py-3 pr-11 rounded-xl border border-gray-300 outline-none focus:border-green-600 focus:ring-2 focus:ring-green-100"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => togglePasswordVisibility("confirm")}
                                        aria-label={showPasswords.confirm ? "Hide confirm password" : "Show confirm password"}
                                        title={showPasswords.confirm ? "Hide confirm password" : "Show confirm password"}
                                        className="icon-btn absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-green-700"
                                    >
                                        {showPasswords.confirm ? (
                                            <EyeOff className="icon-md" aria-hidden="true" />
                                        ) : (
                                            <Eye className="icon-md" aria-hidden="true" />
                                        )}
                                    </button>
                                </div>
                            </div>

                        </div>

                        {passwordMessage && (
                            <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800">
                                {passwordMessage}
                            </div>
                        )}

                        {passwordError && (
                            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                                {passwordError}
                            </div>
                        )}

                        <div>
                            <button
                                type="submit"
                                disabled={changingPassword}
                                className="w-full sm:w-auto px-7 py-3 rounded-xl bg-green-700 text-white font-semibold hover:bg-green-800 transition disabled:bg-gray-400"
                            >
                                {changingPassword ? "Changing Password..." : "Change Password"}
                            </button>
                        </div>

                    </form>

                </div>

                {/* ======================================
                    DRIVING LICENSE SECTION
                ====================================== */}

                <div className="bg-white rounded-3xl shadow-sm border border-green-100 p-6 md:p-10 mt-8">

                    <div className="mb-6">

                        <p className="text-green-700 font-semibold text-sm uppercase tracking-wide">
                            Driver Verification
                        </p>

                        <h2 className="text-2xl font-bold text-gray-900 mt-2">
                            Driving License
                        </h2>

                        <p className="text-sm text-gray-500 mt-2">
                            Submit your driving license to become eligible to publish rides.
                        </p>

                    </div>

                    {/* LOADING */}
                    {licenseLoading ? (

                        <div className="p-5 rounded-xl bg-gray-50 text-gray-600">
                            Loading driving license information...
                        </div>

                    ) : (

                        <>

                            {/* CURRENT STATUS */}
                            <div className="p-5 rounded-xl border border-gray-200 bg-gray-50 mb-6">

                                <p className="text-sm font-semibold text-gray-600">
                                    Current Submission Status
                                </p>

                                <div className="mt-2">

                                    {license?.status === "SUBMITTED" ? (

                                        <span className="inline-block px-4 py-2 rounded-full bg-yellow-100 text-yellow-800 text-sm font-bold">
                                            SUBMITTED
                                        </span>

                                    ) : (

                                        <span className="inline-block px-4 py-2 rounded-full bg-gray-200 text-gray-700 text-sm font-bold">
                                            NOT SUBMITTED
                                        </span>

                                    )}

                                </div>

                                {license?.submittedAt && (

                                    <p className="text-xs text-gray-500 mt-3">
                                        Submitted on:{" "}
                                        {new Date(license.submittedAt).toLocaleString()}
                                    </p>

                                )}

                                {license?.status === "SUBMITTED" && (

                                    <p className="text-sm text-gray-600 mt-3">
                                        Your driving license has been uploaded successfully. Independent verification is not yet implemented.
                                    </p>

                                )}

                            </div>

                            {/* FILE SELECTION */}
                            <div>

                                <label className="block text-sm font-semibold text-gray-700 mb-3">
                                    {license?.status === "SUBMITTED"
                                        ? "Replace Driving License"
                                        : "Upload Driving License"}
                                </label>

                                <input
                                    ref={licenseInputRef}
                                    type="file"
                                    accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                                    onChange={handleLicenseChange}
                                    disabled={licenseUploading}
                                    className="block w-full text-sm text-gray-600 file:mr-4 file:py-3 file:px-5 file:rounded-xl file:border-0 file:bg-green-100 file:text-green-800 file:font-semibold hover:file:bg-green-200 file:cursor-pointer"
                                />

                                <p className="text-xs text-gray-500 mt-2">
                                    Accepted formats: JPG, JPEG and PNG. Maximum size: 4 MB.
                                </p>
                            </div>

                            {/* IMAGE PREVIEW */}
                            {licensePreview && (

                                <div className="mt-6">

                                    <p className="text-sm font-semibold text-gray-700 mb-3">
                                        Selected Image Preview
                                    </p>

                                    <div className="border border-gray-200 rounded-xl p-3 inline-block">

                                        <img
                                            src={licensePreview}
                                            alt="Selected driving license"
                                            className="max-w-full max-h-64 rounded-lg object-contain"
                                        />

                                    </div>

                                    <p className="text-xs text-gray-500 mt-2">
                                        File: {licenseFile?.name}
                                    </p>

                                </div>

                            )}

                            {/* SUCCESS MESSAGE */}
                            {licenseMessage && (

                                <div className="mt-5 p-4 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800">
                                    {licenseMessage}
                                </div>

                            )}

                            {/* ERROR MESSAGE */}
                            {licenseError && (

                                <div className="mt-5 p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                                    {licenseError}
                                </div>

                            )}

                            {/* UPLOAD BUTTON */}
                            <div className="mt-6">

                                <button
                                    type="button"
                                    onClick={handleLicenseUpload}
                                    disabled={!licenseFile || licenseUploading}
                                    className="w-full sm:w-auto px-7 py-3 rounded-xl bg-green-700 text-white font-semibold hover:bg-green-800 transition disabled:bg-gray-400 disabled:cursor-not-allowed"
                                >

                                    {licenseUploading
                                        ? "Uploading..."
                                        : license?.status === "SUBMITTED"
                                            ? "Replace License"
                                            : "Submit License"}

                                </button>

                            </div>

                        </>

                    )}

                </div>

                {/* BACK TO DASHBOARD */}
                <div className="mt-7 text-center">

                    <Link
                        to={dashboardPath}
                        className="text-green-700 font-semibold hover:text-green-900"
                    >
                        ← Back to Dashboard
                    </Link>

                </div>

            </main>

            {/* FOOTER */}
            <footer className="text-center py-6 text-sm text-gray-500">
                © 2026 EcoPool. Travel Together, Travel Better.
            </footer>

        </div>
    );
}