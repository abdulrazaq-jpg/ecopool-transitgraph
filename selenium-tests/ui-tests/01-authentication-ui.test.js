require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until } = require("selenium-webdriver");
const assert = require("node:assert/strict");

describe("EcoPool - Registration and Authentication UI Testing", function () {

    this.timeout(300000);

    let driver;

    const BASE_URL = (process.env.BASE_URL || "").replace(/\/+$/, "");

    const accounts = [
        {
            type: "Student",
            id: process.env.REG_STUDENT_ID,
            password: process.env.REG_STUDENT_PASSWORD,
            dashboard: "/student-dashboard"
        },
        {
            type: "Faculty",
            id: process.env.REG_FACULTY_ID,
            password: process.env.REG_FACULTY_PASSWORD,
            dashboard: "/faculty-dashboard"
        }
    ];

    const submitLocator = By.css("form button[type='submit']");

    const logoutLocator = By.xpath(
        "//header//button[normalize-space()='Logout']"
    );

    const sampleRegistration = {
        accountType: "Student",
        institutionalId: "INVALID_UI_TEST_" + Date.now(),
        contactNumber: "6000000000",
        password: "TestPassword123!",
        confirmPassword: "TestPassword123!"
    };

    // ==========================================
    // ENVIRONMENT VERIFICATION
    // ==========================================

    before(function () {

        assert.ok(BASE_URL, "BASE_URL is missing");

        for (const account of accounts) {

            assert.ok(
                account.id,
                `${account.type} test ID is missing`
            );

            assert.ok(
                account.password,
                `${account.type} test password is missing`
            );
        }

        console.log("Environment configuration verified");
        console.log("Student and Faculty test accounts available");
    });

    // ==========================================
    // BROWSER SETUP
    // ==========================================

    beforeEach(async function () {

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();
    });

    afterEach(async function () {

        if (driver) {

            await driver.quit();
            driver = null;
        }
    });

    // ==========================================
    // REUSABLE HELPER FUNCTIONS
    // ==========================================

    async function visible(locator) {

        const element = await driver.wait(
            until.elementLocated(locator),
            20000
        );

        await driver.wait(
            until.elementIsVisible(element),
            10000
        );

        return element;
    }

    async function click(locator) {

        const element = await visible(locator);

        await driver.executeScript(
            "arguments[0].scrollIntoView({block: 'center'});",
            element
        );

        await driver.wait(
            until.elementIsEnabled(element),
            10000
        );

        await driver.sleep(500);

        await element.click();
    }

    async function openPage(route) {

        await driver.get(`${BASE_URL}${route}`);

        await visible(By.tagName("body"));

        await driver.sleep(1000);
    }

    async function verifyRoute(route) {

        await driver.wait(async function () {

            const url = new URL(
                await driver.getCurrentUrl()
            );

            return url.pathname === route;

        }, 20000);

        assert.strictEqual(
            new URL(await driver.getCurrentUrl()).pathname,
            route
        );
    }

    async function fill(locator, value) {

        const element = await visible(locator);

        await element.clear();

        if (value !== "") {

            await element.sendKeys(value);
        }
    }

    async function verifyFields(fields) {

        for (const locator of fields) {

            const element = await visible(locator);

            assert.ok(await element.isDisplayed());
        }
    }

    async function verifyValidity(locator, property) {

        const element = await visible(locator);

        const result = await driver.executeScript(
            "return arguments[0].validity[arguments[1]];",
            element,
            property
        );

        assert.strictEqual(
            result,
            true,
            `Expected validation property: ${property}`
        );

        const message = await driver.executeScript(
            "return arguments[0].validationMessage;",
            element
        );

        assert.ok(
            message.trim().length > 0,
            "Validation message is missing"
        );

        console.log("Validation:", message);
    }

    async function verifyAlert(expectedMessage) {

        const alert = await visible(
            By.css("[role='alert']")
        );

        const message = (await alert.getText()).trim();

        assert.ok(
            message.includes(expectedMessage),
            `Expected: ${expectedMessage}. Actual: ${message}`
        );

        console.log("Validation:", message);
    }

    async function selectAccountType(type) {

        await click(By.name("accountType"));

        await click(
            By.css(
                `select[name='accountType'] option[value='${type}']`
            )
        );

        const selected = await driver.findElement(
            By.name("accountType")
        ).getAttribute("value");

        assert.strictEqual(selected, type);
    }

    async function fillRegistration(overrides = {}) {

        const data = {
            ...sampleRegistration,
            ...overrides
        };

        if (data.accountType) {

            await selectAccountType(data.accountType);
        }

        const fields = [
            "institutionalId",
            "contactNumber",
            "password",
            "confirmPassword"
        ];

        for (const field of fields) {

            await fill(
                By.name(field),
                data[field]
            );
        }
    }

    async function verifyPasswordToggle(
        fieldLocator,
        showLabel,
        hideLabel
    ) {

        const field = await visible(fieldLocator);

        assert.strictEqual(
            await field.getAttribute("type"),
            "password"
        );

        await click(
            By.css(`button[aria-label='${showLabel}']`)
        );

        assert.strictEqual(
            await field.getAttribute("type"),
            "text"
        );

        await click(
            By.css(`button[aria-label='${hideLabel}']`)
        );

        assert.strictEqual(
            await field.getAttribute("type"),
            "password"
        );

        console.log("Password visibility toggle verified");
    }

    async function login(account) {

        await openPage("/login");

        await fill(
            By.id("institutionalId"),
            account.id
        );

        await fill(
            By.id("password"),
            account.password
        );

        await click(submitLocator);

        await driver.wait(
            until.urlIs(`${BASE_URL}${account.dashboard}`),
            30000
        );

        await visible(logoutLocator);

        console.log(`${account.type} dashboard displayed`);
    }

    // ==========================================
    // TC-01: HOMEPAGE AND NAVIGATION
    // ==========================================

    it("TC-01: Should display homepage and support navigation",
        async function () {

        await openPage("/");

        await verifyRoute("/");

        const title = await driver.getTitle();

        assert.ok(
            title.trim().length > 0,
            "Page title is missing"
        );

        console.log("Homepage displayed");
        console.log("Page title:", title);

        // How It Works navigation

        await click(
            By.css("a[href$='#how-it-works']")
        );

        await visible(By.id("how-it-works"));

        console.log("How It Works navigation verified");

        // About navigation

        await click(
            By.css("a[href$='#about']")
        );

        await visible(By.id("about"));

        console.log("About navigation verified");

        // Login navigation

        await openPage("/");

        await click(By.css("a[href='/login']"));

        await verifyRoute("/login");

        await visible(By.id("institutionalId"));

        console.log("Login navigation verified");

        // Registration navigation

        await click(By.css("a[href='/register']"));

        await verifyRoute("/register");

        await visible(By.name("accountType"));

        console.log("Registration navigation verified");

        // Return to Login

        await click(
            By.xpath(
                "//div[contains(normalize-space(.), " +
                "'Already have an account?')]/a[@href='/login']"
            )
        );

        await verifyRoute("/login");

        console.log("Return to Login verified");

        await driver.sleep(2000);
    });

    // ==========================================
    // TC-02: REGISTRATION FORM AND ACCOUNT TYPE
    // ==========================================

    it("TC-02: Should display registration fields and account types",
        async function () {

        await openPage("/register");

        await verifyFields([
            By.name("accountType"),
            By.name("institutionalId"),
            By.name("contactNumber"),
            By.name("password"),
            By.name("confirmPassword"),
            submitLocator
        ]);

        console.log("All registration controls displayed");

        for (const type of ["Student", "Faculty"]) {

            await selectAccountType(type);

            console.log("Account type selected:", type);

            await driver.sleep(1000);
        }

        assert.strictEqual(
            await driver.findElement(
                By.name("password")
            ).getAttribute("type"),
            "password"
        );

        assert.strictEqual(
            await driver.findElement(
                By.name("confirmPassword")
            ).getAttribute("type"),
            "password"
        );

        console.log("Registration password masking verified");

        await driver.sleep(2000);
    });

    // ==========================================
    // TC-03: REGISTRATION INPUT VALIDATION
    // ==========================================

    it("TC-03: Should validate registration input fields",
        async function () {

        // Empty form

        await openPage("/register");

        await click(submitLocator);

        const valid = await driver.executeScript(
            "return document.querySelector('form').checkValidity();"
        );

        assert.strictEqual(valid, false);

        console.log("Empty registration form rejected");

        // Representative invalid input combinations

        const scenarios = [
            {
                name: "Missing account type",
                data: { accountType: "" },
                field: "accountType",
                property: "valueMissing"
            },
            {
                name: "Missing institutional ID",
                data: { institutionalId: "" },
                field: "institutionalId",
                property: "valueMissing"
            },
            {
                name: "Missing contact number",
                data: { contactNumber: "" },
                field: "contactNumber",
                property: "valueMissing"
            },
            {
                name: "Short contact number",
                data: { contactNumber: "600123" },
                field: "contactNumber",
                property: "patternMismatch"
            },
            {
                name: "Invalid contact number prefix",
                data: { contactNumber: "1234567890" },
                field: "contactNumber",
                property: "patternMismatch"
            },
            {
                name: "Missing password",
                data: { password: "" },
                field: "password",
                property: "valueMissing"
            },
            {
                name: "Missing confirm password",
                data: { confirmPassword: "" },
                field: "confirmPassword",
                property: "valueMissing"
            },
            {
                name: "Password below minimum length",
                data: {
                    password: "abc1234",
                    confirmPassword: "abc1234"
                },
                field: "password",
                property: "tooShort"
            }
        ];

        for (const scenario of scenarios) {

            await openPage("/register");

            await fillRegistration(scenario.data);

            await click(submitLocator);

            await verifyValidity(
                By.name(scenario.field),
                scenario.property
            );

            await verifyRoute("/register");

            console.log("Passed:", scenario.name);
        }

        // Password mismatch

        await openPage("/register");

        await fillRegistration({
            confirmPassword: "DifferentPassword123!"
        });

        await click(submitLocator);

        await verifyAlert("Passwords do not match.");

        console.log("Mismatched passwords rejected");

        // Verify valid input boundaries without submission

        await openPage("/register");

        await fillRegistration({
            contactNumber: "6000000000",
            password: "Abc12345",
            confirmPassword: "Abc12345"
        });

        for (const field of [
            "contactNumber",
            "password",
            "confirmPassword"
        ]) {

            const element = await visible(By.name(field));

            const valid = await driver.executeScript(
                "return arguments[0].validity.valid;",
                element
            );

            assert.strictEqual(
                valid,
                true,
                `${field} rejected valid boundary input`
            );
        }

        console.log("Valid 10-digit contact number accepted");
        console.log("8-character password boundary accepted");

        // No valid registration is submitted.
        // No additional account is created.

        await driver.sleep(2000);
    });

    // ==========================================
    // TC-04: LOGIN INTERFACE AND VALIDATION
    // ==========================================

    it("TC-04: Should validate login fields and interactive controls",
        async function () {

        await openPage("/login");

        await verifyFields([
            By.id("institutionalId"),
            By.id("password"),
            By.name("rememberMe"),
            By.linkText("Forgot Password?"),
            submitLocator
        ]);

        console.log("Login form controls displayed");

        // Missing institutional ID

        await fill(
            By.id("password"),
            "SamplePassword123"
        );

        await click(submitLocator);

        await verifyValidity(
            By.id("institutionalId"),
            "valueMissing"
        );

        console.log("Missing institutional ID rejected");

        // Missing password

        await openPage("/login");

        await fill(
            By.id("institutionalId"),
            accounts[0].id
        );

        await click(submitLocator);

        await verifyValidity(
            By.id("password"),
            "valueMissing"
        );

        console.log("Missing password rejected");

        // Password visibility

        await fill(
            By.id("password"),
            "SamplePassword123"
        );

        await verifyPasswordToggle(
            By.id("password"),
            "Show password",
            "Hide password"
        );

        // Remember Me checkbox

        const rememberMe = await visible(
            By.name("rememberMe")
        );

        assert.strictEqual(
            await rememberMe.isSelected(),
            false
        );

        await click(By.name("rememberMe"));

        assert.strictEqual(
            await rememberMe.isSelected(),
            true
        );

        await click(By.name("rememberMe"));

        assert.strictEqual(
            await rememberMe.isSelected(),
            false
        );

        console.log("Remember Me checkbox verified");

        // Invalid login response displayed in UI

        await openPage("/login");

        await fill(
            By.id("institutionalId"),
            "UNREGISTERED_UI_TEST_" + Date.now()
        );

        await fill(
            By.id("password"),
            "InvalidTestPassword123"
        );

        await click(submitLocator);

        const error = await visible(
            By.css("p.text-red-600")
        );

        assert.ok(
            (await error.getText()).trim().length > 0
        );

        await verifyRoute("/login");

        console.log("Invalid login error displayed");
        console.log("Message:", await error.getText());

        await driver.sleep(2000);
    });

    // ==========================================
    // TC-05: LOGIN AND LOGOUT NAVIGATION
    // ==========================================

    it("TC-05: Should support Student and Faculty login and logout navigation",
        async function () {

        for (const account of accounts) {

            console.log("Testing community:", account.type);

            await login(account);

            await verifyRoute(account.dashboard);

            assert.ok(
                await driver.findElement(
                    logoutLocator
                ).isDisplayed()
            );

            await driver.sleep(2000);

            // Logout

            await click(logoutLocator);

            await verifyRoute("/login");

            await visible(By.id("institutionalId"));

            console.log(`${account.type} logout verified`);

            // Protected page navigation after logout

            await openPage(account.dashboard);

            await verifyRoute("/login");

            await visible(By.id("institutionalId"));

            console.log(
                `${account.type} protected page redirected to Login`
            );
        }

        await driver.sleep(2000);
    });

    // ==========================================
    // TC-06: FORGOT AND RESET PASSWORD UI
    // ==========================================

    it("TC-06: Should display and validate Forgot and Reset Password interfaces",
        async function () {

        // Forgot Password navigation

        await openPage("/login");

        await click(
            By.linkText("Forgot Password?")
        );

        await verifyRoute("/forgot-password");

        await verifyFields([
            By.id("email"),
            submitLocator,
            By.linkText("Back to Login")
        ]);

        console.log("Forgot Password interface displayed");

        // Empty email

        await click(submitLocator);

        await verifyValidity(
            By.id("email"),
            "valueMissing"
        );

        console.log("Empty email rejected");

        // Invalid email format

        await fill(
            By.id("email"),
            "invalid-email"
        );

        await click(submitLocator);

        await verifyValidity(
            By.id("email"),
            "typeMismatch"
        );

        console.log("Invalid email format rejected");

        // Valid email format without sending reset email

        await fill(
            By.id("email"),
            "ui-test@example.com"
        );

        const email = await visible(By.id("email"));

        assert.strictEqual(
            await driver.executeScript(
                "return arguments[0].validity.valid;",
                email
            ),
            true
        );

        console.log("Valid email format accepted");

        // Return to Login

        await click(By.linkText("Back to Login"));

        await verifyRoute("/login");

        console.log("Back to Login navigation verified");

        // Reset Password page without token

        await openPage("/reset-password");

        await verifyAlert("Invalid Password Reset Link");

        console.log("Missing reset token message displayed");

        await click(
            By.linkText("Request New Reset Link")
        );

        await verifyRoute("/forgot-password");

        console.log("Request New Reset Link navigation verified");

        // Dummy token is used only to display the reset form.
        // No valid password reset request will be submitted.

        const resetRoute =
            "/reset-password?token=selenium-ui-test-only";

        await openPage(resetRoute);

        await verifyFields([
            By.id("newPassword"),
            By.id("confirmNewPassword"),
            submitLocator
        ]);

        console.log("Reset Password form displayed");

        // Empty password fields

        await click(submitLocator);

        await verifyValidity(
            By.id("newPassword"),
            "valueMissing"
        );

        console.log("Empty new password rejected");

        // Short password

        await fill(
            By.id("newPassword"),
            "Abc1234"
        );

        await fill(
            By.id("confirmNewPassword"),
            "Abc1234"
        );

        await click(submitLocator);

        await verifyAlert(
            "Password must contain at least 8 characters."
        );

        console.log("Short reset password rejected");

        // Mismatched passwords

        await fill(
            By.id("newPassword"),
            "TestPassword123!"
        );

        await fill(
            By.id("confirmNewPassword"),
            "DifferentPassword123!"
        );

        await click(submitLocator);

        await verifyAlert("Passwords do not match.");

        console.log("Mismatched reset passwords rejected");

        // Password visibility controls

        await verifyPasswordToggle(
            By.id("newPassword"),
            "Show new password",
            "Hide new password"
        );

        await verifyPasswordToggle(
            By.id("confirmNewPassword"),
            "Show confirm password",
            "Hide confirm password"
        );

        // Return to Login without resetting any password

        await click(By.linkText("Back to Login"));

        await verifyRoute("/login");

        console.log("Reset Password return navigation verified");
        console.log("No account password was modified");

        await driver.sleep(2000);
    });

});