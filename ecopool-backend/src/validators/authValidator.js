import { body } from "express-validator";

// ==========================================
// REGISTRATION VALIDATION
// ==========================================

export const registerValidator = [

    // Validate institutional ID
    body("institutionalId")
        .trim()
        .notEmpty()
        .withMessage("Institutional ID is required.")
        .isLength({ min: 5 })
        .withMessage("Invalid institutional ID format."),

    // Validate contact number
    body("contactNumber")
        .trim()
        .notEmpty()
        .withMessage("Contact number is required.")
        .matches(/^[6-9]\d{9}$/)
        .withMessage("Please enter a valid 10-digit Indian mobile number."),

    // Validate password
    body("password")
        .notEmpty()
        .withMessage("Password is required.")
        .isLength({ min: 8 })
        .withMessage("Password must contain at least 8 characters."),

    // Validate confirm password
    body("confirmPassword")
        .notEmpty()
        .withMessage("Please confirm your password.")
        .custom((value, { req }) => {
            if (value !== req.body.password) {
                throw new Error("Passwords do not match.");
            }

            return true;
        }),

    // Validate account type
    body("accountType")
        .notEmpty()
        .withMessage("Account type is required.")
        .isIn(["Student", "Faculty"])
        .withMessage("Account type must be Student or Faculty.")
];


// ==========================================
// LOGIN VALIDATION
// ==========================================

export const loginValidator = [

    body("institutionalId")
        .trim()
        .notEmpty()
        .withMessage("Institutional ID is required.")
        .isLength({ min: 5 })
        .withMessage("Invalid institutional ID format."),

    body("password")
        .notEmpty()
        .withMessage("Password is required.")

];


// ==========================================
// UPDATE PROFILE VALIDATION
// ==========================================

export const updateProfileValidator = [

    body("fullName")
        .trim()
        .notEmpty()
        .withMessage("Full name cannot be empty.")
        .isLength({ min: 2, max: 100 })
        .withMessage("Full name must be between 2 and 100 characters."),

    body("contactNumber")
        .trim()
        .notEmpty()
        .withMessage("Contact number is required.")
        .matches(/^[6-9]\d{9}$/)
        .withMessage("Please enter a valid 10-digit Indian mobile number."),

    body("department")
        .optional({ values: "null" })
        .isString()
        .withMessage("Department must be text.")
        .trim()
        .isLength({ max: 100 })
        .withMessage("Department cannot exceed 100 characters.")

];


// ==========================================
// CHANGE PASSWORD VALIDATION
// ==========================================

export const changePasswordValidator = [

    body("currentPassword")
        .notEmpty()
        .withMessage("Current password is required."),

    body("newPassword")
        .notEmpty()
        .withMessage("New password is required.")
        .isLength({ min: 8 })
        .withMessage("New password must contain at least 8 characters."),

    body("confirmPassword")
        .notEmpty()
        .withMessage("Please confirm your new password.")
        .custom((value, { req }) => {
            if (value !== req.body.newPassword) {
                throw new Error("Passwords do not match.");
            }

            return true;
        })

];


// ==========================================
// FORGOT PASSWORD VALIDATION
// ==========================================

export const forgotPasswordValidator = [

    body("email")
        .trim()
        .notEmpty()
        .withMessage("Email address is required.")
        .isEmail()
        .withMessage("Please enter a valid email address.")

];


// ==========================================
// RESET PASSWORD VALIDATION
// ==========================================

export const resetPasswordValidator = [

    body("token")
        .trim()
        .notEmpty()
        .withMessage("Invalid or missing password reset token."),

    body("password")
        .notEmpty()
        .withMessage("New password is required.")
        .isLength({ min: 8 })
        .withMessage("Password must contain at least 8 characters."),

    body("confirmPassword")
        .notEmpty()
        .withMessage("Please confirm your new password.")
        .custom((value, { req }) => {
            if (value !== req.body.password) {
                throw new Error("Passwords do not match.");
            }

            return true;
        })

];