import {
    createContext,
    useContext,
    useState,
    useEffect,
    useCallback
} from "react";

import axios from "axios";
import { API_URL } from "../config/api";

const AuthContext = createContext();


export const AuthProvider = ({ children }) => {

    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);


    // 1. Login function
    const login = (token, userData, rememberMe) => {

        // Clear any previous session
        localStorage.removeItem("token");
        localStorage.removeItem("user");

        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");

        // Select storage based on Remember Me
        const storage = rememberMe ? localStorage : sessionStorage;

        storage.setItem("token", token);
        storage.setItem("user", JSON.stringify(userData));

        setUser(userData);
    };


    // 2. Logout function
    const logout = useCallback(() => {

        localStorage.removeItem("token");
        localStorage.removeItem("user");

        sessionStorage.removeItem("token");
        sessionStorage.removeItem("user");

        setUser(null);
    }, []);


    // Update user information in state and storage
    const updateUser = useCallback((userData) => {
        setUser(userData);

        if (localStorage.getItem("token")) {
            localStorage.setItem("user", JSON.stringify(userData));
        } else if (sessionStorage.getItem("token")) {
            sessionStorage.setItem("user", JSON.stringify(userData));
        }
    }, []);


    // 3. Verify existing authentication
    useEffect(() => {

        const checkAuth = async () => {

            const token =
                localStorage.getItem("token") ||
                sessionStorage.getItem("token");

            if (!token) {
                setLoading(false);
                return;
            }

            try {

                const response = await axios.get(
                    `${API_URL}/api/auth/me`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                const userData = response.data.user;

                setUser(userData);

                // Update user information in the storage
                if (localStorage.getItem("token")) {
                    localStorage.setItem(
                        "user",
                        JSON.stringify(userData)
                    );
                } else {
                    sessionStorage.setItem(
                        "user",
                        JSON.stringify(userData)
                    );
                }

            } catch {

                localStorage.removeItem("token");
                localStorage.removeItem("user");

                sessionStorage.removeItem("token");
                sessionStorage.removeItem("user");

                setUser(null);

            } finally {

                setLoading(false);

            }
        };

        checkAuth();

    }, []);

    // Automatically clear expired/invalid sessions on 401 responses
    useEffect(() => {
        const interceptorId = axios.interceptors.response.use(
            (response) => response,
            (error) => {
                const status = error.response?.status;
                const requestUrl = error.config?.url || "";
                const isPublicAuthRequest =
                    requestUrl.includes("/api/auth/login") ||
                    requestUrl.includes("/api/auth/register") ||
                    requestUrl.includes("/api/auth/forgot-password") ||
                    requestUrl.includes("/api/auth/reset-password");

                if (status === 401 && !isPublicAuthRequest) {
                    logout();
                }

                return Promise.reject(error);
            }
        );

        return () => {
            axios.interceptors.response.eject(interceptorId);
        };
    }, [logout]);


    // 4. Provide authentication data
    return (
        <AuthContext.Provider
            value={{
                user,
                isAuthenticated: Boolean(user),
                loading,
                login,
                logout,
                updateUser
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};


// 5. Custom authentication hook
export const useAuth = () => {
    return useContext(AuthContext);
};