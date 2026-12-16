
require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until } = require("selenium-webdriver");
const assert = require("node:assert/strict");

describe("EcoPool Login Testing", function () {

    this.timeout(90000);

    let driver;

    const BASE_URL = process.env.BASE_URL;
    const ID = process.env.TEST_INSTITUTIONAL_ID;
    const PASSWORD = process.env.TEST_PASSWORD;
    const ACCOUNT_TYPE = process.env.TEST_ACCOUNT_TYPE;

    // Verify environment configuration
    before(function () {
        assert.ok(BASE_URL, "BASE_URL is missing");
        assert.ok(ID, "Test Institutional ID is missing");
        assert.ok(PASSWORD, "Test password is missing");

        assert.ok(
            ["Student", "Faculty"].includes(ACCOUNT_TYPE),
            "Account type must be Student or Faculty"
        );
    });

    // Open Chrome before every test case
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

    // LOGIN-01: Verify login page
    it("LOGIN-01: Should display the login form", async function () {

        console.log("Checking login form elements");

        const idField = await driver.findElement(
            By.id("institutionalId")
        );

        const passwordField = await driver.findElement(
            By.id("password")
        );

        const loginButton = await driver.findElement(
            By.css("form button[type='submit']")
        );

        assert.ok(await idField.isDisplayed());
        assert.ok(await passwordField.isDisplayed());
        assert.ok(await loginButton.isDisplayed());

        console.log("Login form displayed successfully");

        await driver.sleep(3000);
    });

    // LOGIN-02: Valid credentials
    it("LOGIN-02: Should login with valid credentials", async function () {

        console.log("Entering valid Institutional ID");

        await driver.findElement(
            By.id("institutionalId")
        ).sendKeys(ID);

        await driver.sleep(1000);

        console.log("Entering valid password");

        await driver.findElement(
            By.id("password")
        ).sendKeys(PASSWORD);

        await driver.sleep(1000);

        console.log("Clicking Login button");

        await driver.findElement(
            By.css("form button[type='submit']")
        ).click();

        const expectedDashboard =
            ACCOUNT_TYPE === "Faculty"
                ? "/faculty-dashboard"
                : "/student-dashboard";

        await driver.wait(
            until.urlContains(expectedDashboard),
            25000
        );

        const currentURL = await driver.getCurrentUrl();

        assert.strictEqual(
            new URL(currentURL).pathname,
            expectedDashboard
        );

        console.log("Login successful");
        console.log("Dashboard:", currentURL);

        await driver.sleep(5000);
    });

    // LOGIN-03: Incorrect password
    it("LOGIN-03: Should reject incorrect password", async function () {

        console.log("Entering valid Institutional ID");

        await driver.findElement(
            By.id("institutionalId")
        ).sendKeys(ID);

        await driver.sleep(1000);

        console.log("Entering incorrect password");

        await driver.findElement(
            By.id("password")
        ).sendKeys(PASSWORD + "_wrong");

        await driver.sleep(1000);

        await driver.findElement(
            By.css("form button[type='submit']")
        ).click();

        const errorMessage = await driver.wait(
            until.elementLocated(By.css("p.text-red-600")),
            20000
        );

        await driver.wait(
            until.elementIsVisible(errorMessage),
            5000
        );

        const errorText = await errorMessage.getText();

        assert.ok(errorText.trim().length > 0);

        assert.strictEqual(
            new URL(await driver.getCurrentUrl()).pathname,
            "/login"
        );

        console.log("Error displayed:", errorText);

        await driver.sleep(5000);
    });

    // LOGIN-04: Empty credentials
    it("LOGIN-04: Should prevent empty form submission", async function () {

        console.log("Submitting empty login form");

        await driver.findElement(
            By.css("form button[type='submit']")
        ).click();

        const isValid = await driver.executeScript(
            "return document.querySelector('form').checkValidity();"
        );

        assert.strictEqual(isValid, false);

        assert.strictEqual(
            new URL(await driver.getCurrentUrl()).pathname,
            "/login"
        );

        console.log("Empty form submission prevented");

        await driver.sleep(4000);
    });

    // LOGIN-05: Password visibility
    it("LOGIN-05: Should toggle password visibility", async function () {

        const passwordField = await driver.findElement(
            By.id("password")
        );

        await passwordField.sendKeys("SamplePassword123");

        assert.strictEqual(
            await passwordField.getAttribute("type"),
            "password"
        );

        console.log("Password initially hidden");

        await driver.sleep(2000);

        await driver.findElement(
            By.css("[aria-label='Show password']")
        ).click();

        assert.strictEqual(
            await passwordField.getAttribute("type"),
            "text"
        );

        console.log("Password visibility enabled");

        await driver.sleep(3000);

        await driver.findElement(
            By.css("[aria-label='Hide password']")
        ).click();

        assert.strictEqual(
            await passwordField.getAttribute("type"),
            "password"
        );

        console.log("Password visibility disabled");

        await driver.sleep(3000);
    });

    // Close Chrome after every test case
    afterEach(async function () {

        if (driver) {
            await driver.quit();
            driver = null;
        }

    });

});
