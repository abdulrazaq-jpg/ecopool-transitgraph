
require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until } = require("selenium-webdriver");
const assert = require("node:assert/strict");

describe("EcoPool Successful Registration Testing", function () {

    this.timeout(120000);

    let driver;

    const BASE_URL = process.env.BASE_URL;

    const student = {
        accountType: "Student",
        institutionalId: process.env.REG_STUDENT_ID,
        contactNumber: process.env.REG_STUDENT_CONTACT,
        password: process.env.REG_STUDENT_PASSWORD,
        dashboard: "/student-dashboard"
    };

    const faculty = {
        accountType: "Faculty",
        institutionalId: process.env.REG_FACULTY_ID,
        contactNumber: process.env.REG_FACULTY_CONTACT,
        password: process.env.REG_FACULTY_PASSWORD,
        dashboard: "/faculty-dashboard"
    };

    // Verify environment configuration

    before(function () {

        if (process.env.ALLOW_REGISTRATION_TESTS !== "true") {
            this.skip();
        }

        assert.ok(BASE_URL, "BASE_URL is missing");

        for (const account of [student, faculty]) {

            assert.ok(
                account.institutionalId,
                `${account.accountType} ID is missing`
            );

            assert.ok(
                /^[6-9]\d{9}$/.test(account.contactNumber || ""),
                `${account.accountType} contact number is invalid`
            );

            assert.ok(
                account.password && account.password.length >= 8,
                `${account.accountType} password is invalid`
            );
        }
    });

    // Launch Chrome before every test

    beforeEach(async function () {

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();

        await driver.get(`${BASE_URL}/register`);

        await driver.wait(
            until.elementLocated(By.name("accountType")),
            15000
        );

        await driver.sleep(2000);
    });

    // Helper: Register and verify a new account

    async function registerAccount(account) {

        console.log(
            "Starting registration:",
            account.accountType
        );

        // Select account type

        await driver.findElement(
            By.name("accountType")
        ).click();

        await driver.findElement(
            By.css(
                `select[name='accountType'] option[value='${account.accountType}']`
            )
        ).click();

        await driver.sleep(1000);

        // Enter Institutional ID

        await driver.findElement(
            By.name("institutionalId")
        ).sendKeys(account.institutionalId);

        await driver.sleep(1000);

        // Enter contact number

        await driver.findElement(
            By.name("contactNumber")
        ).sendKeys(account.contactNumber);

        await driver.sleep(1000);

        // Enter password

        await driver.findElement(
            By.name("password")
        ).sendKeys(account.password);

        // Confirm password

        await driver.findElement(
            By.name("confirmPassword")
        ).sendKeys(account.password);

        await driver.sleep(1000);

        // Submit registration form

        const submitButton = await driver.findElement(
            By.css("form button[type='submit']")
        );

        await driver.executeScript(
            "arguments[0].scrollIntoView({block: 'center'});",
            submitButton
        );

        await driver.sleep(1000);

        console.log("Submitting registration form");

        await submitButton.click();

        // Wait for success or error response

        const response = await driver.wait(
            async function () {

                const elements = await driver.findElements(
                    By.css("[role='status'], [role='alert']")
                );

                for (const element of elements) {

                    if (await element.isDisplayed()) {
                        return element;
                    }
                }

                return false;
            },
            30000
        );

        const responseText = await response.getText();

        assert.strictEqual(
            responseText,
            "Registration successful!",
            `Registration failed: ${responseText}`
        );

        console.log(responseText);

        // Verify registration form resets

        const fields = [
            "accountType",
            "institutionalId",
            "contactNumber",
            "password",
            "confirmPassword"
        ];

        for (const field of fields) {

            const value = await driver.findElement(
                By.name(field)
            ).getAttribute("value");

            assert.strictEqual(
                value,
                "",
                `${field} was not reset`
            );
        }

        console.log("Registration form reset successfully");

        await driver.sleep(5000);

        // Navigate to login using registration page link

        const loginLink = await driver.findElement(
            By.xpath(
                "//div[contains(normalize-space(.), 'Already have an account?')]/a[@href='/login']"
            )
        );

        await driver.executeScript(
            "arguments[0].scrollIntoView({block: 'center'});",
            loginLink
        );

        await driver.wait(
            until.elementIsVisible(loginLink),
            10000
        );

        await driver.sleep(1500);

        await loginLink.click();

        await driver.wait(
            until.urlIs(`${BASE_URL}/login`),
            15000
        );

        await driver.wait(
            until.elementLocated(By.id("institutionalId")),
            15000
        );

        // Login with the newly registered account

        console.log("Verifying newly registered account");

        await driver.findElement(
            By.id("institutionalId")
        ).sendKeys(account.institutionalId);

        await driver.sleep(1000);

        await driver.findElement(
            By.id("password")
        ).sendKeys(account.password);

        await driver.sleep(1000);

        await driver.findElement(
            By.css("form button[type='submit']")
        ).click();

        // Verify correct dashboard redirection

        await driver.wait(
            until.urlIs(`${BASE_URL}${account.dashboard}`),
            30000
        );

        await driver.wait(
            until.elementLocated(
                By.xpath("//header//button[normalize-space()='Logout']")
            ),
            15000
        );

        const currentURL = await driver.getCurrentUrl();

        assert.strictEqual(
            new URL(currentURL).pathname,
            account.dashboard
        );

        console.log("New account login successful");
        console.log("Dashboard:", currentURL);

        await driver.sleep(5000);
    }

    // REG-14: Student registration

    it("REG-14: Should register a valid Student account",
        async function () {

        await registerAccount(student);

        console.log("Student registration test passed");
    });

    // REG-15: Faculty registration

    it("REG-15: Should register a valid Faculty account",
        async function () {

        await registerAccount(faculty);

        console.log("Faculty registration test passed");
    });

    // Close Chrome after every test

    afterEach(async function () {

        if (driver) {

            await driver.quit();

            driver = null;
        }
    });

});
