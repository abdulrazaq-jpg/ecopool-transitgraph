
require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until } = require("selenium-webdriver");
const assert = require("node:assert/strict");

describe("EcoPool Advanced Authentication Testing", function () {

    this.timeout(120000);

    let driver;

    const BASE_URL = process.env.BASE_URL;
    const ID = process.env.TEST_INSTITUTIONAL_ID;
    const PASSWORD = process.env.TEST_PASSWORD;
    const ACCOUNT_TYPE = process.env.TEST_ACCOUNT_TYPE;

    const dashboard = ACCOUNT_TYPE === "Faculty"
        ? "/faculty-dashboard"
        : "/student-dashboard";

    const unauthorizedDashboard = ACCOUNT_TYPE === "Faculty"
        ? "/student-dashboard"
        : "/faculty-dashboard";

    const logoutLocator = By.xpath(
        "//header//button[normalize-space()='Logout']"
    );

    // Verify environment configuration

    before(function () {
        assert.ok(BASE_URL, "BASE_URL is missing");
        assert.ok(ID, "Institutional ID is missing");
        assert.ok(PASSWORD, "Password is missing");

        assert.ok(
            ["Student", "Faculty"].includes(ACCOUNT_TYPE),
            "Account type must be Student or Faculty"
        );
    });

    // Initialize browser

    beforeEach(async function () {

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        await driver.get(`${BASE_URL}/login`);

        await driver.wait(
            until.elementLocated(By.id("institutionalId")),
            15000
        );

        await driver.sleep(2000);
    });

    // Helper function: perform login

    async function performLogin(rememberMe = false) {

        await driver.findElement(
            By.id("institutionalId")
        ).sendKeys(ID);

        await driver.sleep(1000);

        await driver.findElement(
            By.id("password")
        ).sendKeys(PASSWORD);

        if (rememberMe) {

            await driver.findElement(
                By.name("rememberMe")
            ).click();

            console.log("Remember Me enabled");
        }

        await driver.findElement(
            By.css("form button[type='submit']")
        ).click();

        await driver.wait(
            until.urlIs(`${BASE_URL}${dashboard}`),
            25000
        );

        await driver.wait(
            until.elementLocated(logoutLocator),
            15000
        );

        console.log("Login successful");
    }

    // Helper function: inspect authentication storage
    // Returns only booleans, not actual tokens.

    async function getStorageState() {

        return await driver.executeScript(`
            return {
                localToken: Boolean(localStorage.getItem("token")),
                localUser: Boolean(localStorage.getItem("user")),
                sessionToken: Boolean(sessionStorage.getItem("token")),
                sessionUser: Boolean(sessionStorage.getItem("user"))
            };
        `);
    }

    // AUTH-01: Unregistered Institutional ID

    it("AUTH-01: Should reject unregistered Institutional ID",
        async function () {

        await driver.findElement(
            By.id("institutionalId")
        ).sendKeys("UNREGISTERED_TEST_" + Date.now());

        await driver.findElement(
            By.id("password")
        ).sendKeys("InvalidTestPassword123");

        await driver.findElement(
            By.css("form button[type='submit']")
        ).click();

        const error = await driver.wait(
            until.elementLocated(By.css("p.text-red-600")),
            20000
        );

        await driver.wait(
            until.elementIsVisible(error),
            5000
        );

        assert.ok((await error.getText()).trim().length > 0);

        assert.strictEqual(
            new URL(await driver.getCurrentUrl()).pathname,
            "/login"
        );

        console.log("Error:", await error.getText());

        await driver.sleep(3000);
    });

    // AUTH-02: Empty Institutional ID

    it("AUTH-02: Should reject empty Institutional ID",
        async function () {

        await driver.findElement(
            By.id("password")
        ).sendKeys("SamplePassword123");

        await driver.findElement(
            By.css("form button[type='submit']")
        ).click();

        const missing = await driver.executeScript(`
            return document.getElementById(
                "institutionalId"
            ).validity.valueMissing;
        `);

        assert.strictEqual(missing, true);

        assert.strictEqual(
            new URL(await driver.getCurrentUrl()).pathname,
            "/login"
        );

        console.log("Empty Institutional ID rejected");

        await driver.sleep(3000);
    });

    // AUTH-03: Empty password

    it("AUTH-03: Should reject empty password",
        async function () {

        await driver.findElement(
            By.id("institutionalId")
        ).sendKeys(ID);

        await driver.findElement(
            By.css("form button[type='submit']")
        ).click();

        const missing = await driver.executeScript(`
            return document.getElementById(
                "password"
            ).validity.valueMissing;
        `);

        assert.strictEqual(missing, true);

        assert.strictEqual(
            new URL(await driver.getCurrentUrl()).pathname,
            "/login"
        );

        console.log("Empty password rejected");

        await driver.sleep(3000);
    });

    // AUTH-04: Remember Me enabled

    it("AUTH-04: Should store authentication in localStorage",
        async function () {

        await performLogin(true);

        const storage = await getStorageState();

        assert.strictEqual(storage.localToken, true);
        assert.strictEqual(storage.localUser, true);

        assert.strictEqual(storage.sessionToken, false);
        assert.strictEqual(storage.sessionUser, false);

        console.log("Authentication stored in localStorage");

        await driver.sleep(3000);
    });

    // AUTH-05: Remember Me disabled

    it("AUTH-05: Should store authentication in sessionStorage",
        async function () {

        await performLogin(false);

        const storage = await getStorageState();

        assert.strictEqual(storage.sessionToken, true);
        assert.strictEqual(storage.sessionUser, true);

        assert.strictEqual(storage.localToken, false);
        assert.strictEqual(storage.localUser, false);

        console.log("Authentication stored in sessionStorage");

        await driver.sleep(3000);
    });

    // AUTH-06: Refresh with Remember Me

    it("AUTH-06: Should remain logged in after refresh with Remember Me",
        async function () {

        await performLogin(true);

        await driver.navigate().refresh();

        await driver.wait(
            until.elementLocated(logoutLocator),
            25000
        );

        const storage = await getStorageState();

        assert.strictEqual(storage.localToken, true);
        assert.strictEqual(storage.localUser, true);

        assert.strictEqual(
            new URL(await driver.getCurrentUrl()).pathname,
            dashboard
        );

        console.log("Authentication persisted after refresh");

        await driver.sleep(3000);
    });

    // AUTH-07: Refresh without Remember Me

    it("AUTH-07: Should remain logged in after refresh without Remember Me",
        async function () {

        await performLogin(false);

        await driver.navigate().refresh();

        await driver.wait(
            until.elementLocated(logoutLocator),
            25000
        );

        const storage = await getStorageState();

        assert.strictEqual(storage.sessionToken, true);
        assert.strictEqual(storage.sessionUser, true);

        assert.strictEqual(
            new URL(await driver.getCurrentUrl()).pathname,
            dashboard
        );

        console.log("Session persisted after refresh");

        await driver.sleep(3000);
    });

    // AUTH-08: Logout

    it("AUTH-08: Should logout and clear authentication data",
        async function () {

        // Verify logout for both storage modes.

        for (const rememberMe of [true, false]) {

            await performLogin(rememberMe);

            await driver.findElement(logoutLocator).click();

            await driver.wait(
                until.urlIs(`${BASE_URL}/login`),
                15000
            );

            const storage = await getStorageState();

            assert.strictEqual(storage.localToken, false);
            assert.strictEqual(storage.localUser, false);

            assert.strictEqual(storage.sessionToken, false);
            assert.strictEqual(storage.sessionUser, false);

            console.log(
                "Logout successful. Remember Me:",
                rememberMe
            );

            await driver.get(`${BASE_URL}${dashboard}`);

            await driver.wait(
                until.urlIs(`${BASE_URL}/login`),
                15000
            );

            await driver.wait(
                until.elementLocated(By.id("institutionalId")),
                15000
            );

            console.log("Protected dashboard blocked after logout");
        }

        await driver.sleep(3000);
    });

    // AUTH-09: Protected route access without login

    it("AUTH-09: Should block unauthenticated protected routes",
        async function () {

        const protectedRoutes = [
            "/student-dashboard",
            "/faculty-dashboard",
            "/profile",
            "/find-rides",
            "/create-ride",
            "/my-published-rides",
            "/ride-requests",
            "/my-ride-requests",
            "/notifications"
        ];

        for (const route of protectedRoutes) {

            await driver.get(`${BASE_URL}${route}`);

            await driver.wait(
                until.urlIs(`${BASE_URL}/login`),
                15000
            );

            await driver.wait(
                until.elementLocated(By.id("institutionalId")),
                15000
            );

            console.log("Access correctly blocked:", route);
        }

        await driver.sleep(3000);
    });

    // AUTH-10: Unauthorized dashboard access

    it("AUTH-10: Should block access to unauthorized dashboard",
        async function () {

        await performLogin(false);

        console.log("Attempting unauthorized dashboard access");

        await driver.get(
            `${BASE_URL}${unauthorizedDashboard}`
        );

        await driver.wait(
            until.urlIs(`${BASE_URL}${dashboard}`),
            25000
        );

        await driver.wait(
            until.elementLocated(logoutLocator),
            15000
        );

        assert.strictEqual(
            new URL(await driver.getCurrentUrl()).pathname,
            dashboard
        );

        console.log("Redirected to correct dashboard:", dashboard);

        await driver.sleep(3000);
    });

    // AUTH-11: Forgot Password navigation

    it("AUTH-11: Should navigate to Forgot Password page",
        async function () {

        await driver.findElement(
            By.linkText("Forgot Password?")
        ).click();

        await driver.wait(
            until.urlIs(`${BASE_URL}/forgot-password`),
            15000
        );

        console.log("Forgot Password navigation successful");

        await driver.sleep(3000);
    });

    // AUTH-12: Register navigation

    it("AUTH-12: Should navigate to Registration page",
        async function () {

        await driver.findElement(
            By.css("a[href='/register']")
        ).click();

        await driver.wait(
            until.urlIs(`${BASE_URL}/register`),
            15000
        );

        console.log("Registration navigation successful");

        await driver.sleep(3000);
    });

    // Close browser after each test

    afterEach(async function () {

        if (driver) {
            await driver.quit();
            driver = null;
        }

    });

});
