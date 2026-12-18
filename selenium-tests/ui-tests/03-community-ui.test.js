require("dotenv").config({
    path: require("path").join(__dirname, "../.env")
});

const { Builder, By, until } = require("selenium-webdriver");const assert = require("node:assert/strict");

describe("EcoPool - Community-Based Access Control UI Testing", function () {

    this.timeout(300000);

    let driver;

    const BASE_URL = (process.env.BASE_URL || "")
        .replace(/\/+$/, "");

    const accounts = {

        Student: {

            id: process.env.REG_STUDENT_ID,

            password: process.env.REG_STUDENT_PASSWORD,

            dashboard: "/student-dashboard",

            oppositeDashboard: "/faculty-dashboard"
        },

        Faculty: {

            id: process.env.REG_FACULTY_ID,

            password: process.env.REG_FACULTY_PASSWORD,

            dashboard: "/faculty-dashboard",

            oppositeDashboard: "/student-dashboard"
        }
    };

    const availableSection = By.xpath(
        "//main//section[.//h2[normalize-space()='Available Rides']]"
    );

    // Verify environment configuration.

    before(function () {

        assert.ok(BASE_URL, "BASE_URL is missing");

        for (const [role, account] of Object.entries(accounts)) {

            assert.ok(
                account.id,
                `${role} test ID is missing`
            );

            assert.ok(
                account.password,
                `${role} test password is missing`
            );
        }

        console.log(
            "Student and Faculty environment configuration verified"
        );
    });

    // Helper: Launch a fresh Chrome browser.

    async function launchBrowser() {

        await closeBrowser();

        driver = await new Builder()
            .forBrowser("chrome")
            .build();

        await driver.manage().window().maximize();
    }

    // Helper: Close Chrome.

    async function closeBrowser() {

        if (driver) {

            try {

                await driver.quit();

            } finally {

                driver = null;
            }
        }
    }

    // Helper: Locate visible elements.

    async function visible(locator) {

    return await driver.wait(async () => {

        try {

            const elements = await driver.findElements(locator);

            for (const element of elements) {

                if (await element.isDisplayed()) {

                    return element;
                }
            }

            return false;

        } catch (err) {

            if (err instanceof error.StaleElementReferenceError) {

                return false;
            }

            throw err;
        }

    }, 30000, `Visible element not found: ${locator}`);
}

    // Helper: Check whether an element is displayed.

   async function isDisplayed(locator) {

    for (let attempt = 0; attempt < 5; attempt++) {

        try {

            const elements = await driver.findElements(locator);

            for (const element of elements) {

                if (await element.isDisplayed()) {

                    return true;
                }
            }

            return false;

        } catch (err) {

            if (!(err instanceof error.StaleElementReferenceError)) {

                throw err;
            }

            if (attempt === 4) {

                throw err;
            }

            await driver.sleep(300);
        }
    }
}

    // Helper: Scroll and click.

    async function click(locator) {

        const element = await visible(locator);

        await driver.wait(
            until.elementIsEnabled(element),
            10000
        );

        await driver.executeScript(
            "arguments[0].scrollIntoView({block:'center', inline:'nearest', behavior:'instant'});",
            element
        );

        await driver.sleep(800);

        await element.click();
    }

    // Helper: Dashboard identification.

    function dashboardLabel(role) {

        return By.xpath(
            `//main//p[normalize-space()='${role.toUpperCase()} DASHBOARD']`
        );
    }

    // Helper: Login using the selected account.

    async function login(role) {

        const account = accounts[role];

        await driver.get(`${BASE_URL}/login`);

        await (
            await visible(By.id("institutionalId"))
        ).sendKeys(account.id);

        await (
            await visible(By.id("password"))
        ).sendKeys(account.password);

        await click(
            By.css("form button[type='submit']")
        );

        await driver.wait(
            until.urlIs(`${BASE_URL}${account.dashboard}`),
            30000
        );

        console.log(`${role} login successful`);
    }

    // Helper: Verify dashboard and wait for loading.

    async function verifyDashboard(role) {

        await visible(dashboardLabel(role));

        await visible(
            By.xpath(
                "//main//h1[starts-with(normalize-space(.),'Welcome,')]"
            )
        );

        const loading = By.xpath(
            "//p[normalize-space()='Loading your dashboard...' or normalize-space()='Loading Faculty Dashboard...']"
        );

        await driver.wait(async () => {

            return !(await isDisplayed(loading));

        }, 30000, `${role} dashboard did not finish loading`);

        const errors = await driver.findElements(
            By.css(
                "main .bg-red-50, main .bg-red-100"
            )
        );

        for (const error of errors) {

            if (await error.isDisplayed()) {

                assert.fail(
                    `${role} dashboard error: ${await error.getText()}`
                );
            }
        }

        const oppositeRole =
            role === "Student" ? "Faculty" : "Student";

        assert.equal(
            await isDisplayed(dashboardLabel(oppositeRole)),
            false,
            "Incorrect community dashboard displayed"
        );

        console.log(
            `${role.toUpperCase()} DASHBOARD verified`
        );

        await driver.sleep(1500);
    }

    // Helper: Read available ride IDs from visible UI links.

    async function getAvailableRideIds(role) {

        const section = await visible(availableSection);

        await driver.executeScript(
            "arguments[0].scrollIntoView({block:'center', behavior:'instant'});",
            section
        );

        await driver.sleep(1000);

        const links = await section.findElements(
            By.css("a[href^='/ride/']")
        );

        const rideIds = new Set();

        for (const link of links) {

            if (!(await link.isDisplayed())) {

                continue;
            }

            const href = await link.getAttribute("href");

            const ridePath = new URL(href).pathname;

            const id = ridePath.split("/").pop();

            assert.ok(id, "Ride ID is missing");

            rideIds.add(id);
        }

        if (rideIds.size === 0) {

            const emptyState = await section.findElement(
                By.xpath(
                    ".//p[normalize-space()='No available rides at the moment.']"
                )
            );

            assert.ok(
                await emptyState.isDisplayed()
            );

            console.log(
                `${role}: No available rides at the moment`
            );

        } else {

            console.log(
                `${role}: ${rideIds.size} available ride(s) displayed`
            );
        }

        return [...rideIds];
    }

    // Helper: Verify community-specific Find Rides navigation.

    async function verifyFindRides(role) {

        const account = accounts[role];

        await click(
            By.xpath(
                "//main//a[@href='/find-rides' and normalize-space()='Find a Ride']"
            )
        );

        await driver.wait(
            until.urlIs(`${BASE_URL}/find-rides`),
            15000
        );

        await visible(
            By.xpath(
                "//h1[normalize-space()='Find Your Ride']"
            )
        );

        await visible(
            By.xpath(
                "//h2[normalize-space()='Search for available rides']"
            )
        );

        const dashboardLink = By.xpath(
            "//nav//a[normalize-space()='Dashboard']"
        );

        const link = await visible(dashboardLink);

        const href = await link.getAttribute("href");

        assert.equal(
            new URL(href).pathname,
            account.dashboard,
            `${role} dashboard navigation is incorrect`
        );

        console.log(
            `${role} Find Rides interface verified`
        );

        console.log(
            `${role} dashboard link points to the correct community`
        );

        await driver.sleep(1500);

        await click(dashboardLink);

        await driver.wait(
            until.urlIs(`${BASE_URL}${account.dashboard}`),
            15000
        );

        await verifyDashboard(role);
    }

    // Helper: Verify opposite community dashboard restriction.

    async function verifyOppositeDashboardRestriction(role) {

        const account = accounts[role];

        const oppositeRole =
            role === "Student" ? "Faculty" : "Student";

        console.log(
            `${role} attempting to access ${oppositeRole} dashboard`
        );

        await driver.get(
            `${BASE_URL}${account.oppositeDashboard}`
        );

        // Accept redirection to the user's own dashboard
        // or the login page as restricted access.

        await driver.wait(async () => {

            const currentPath = new URL(
                await driver.getCurrentUrl()
            ).pathname;

            return currentPath === account.dashboard ||
                currentPath === "/login";

        }, 30000,
        `${role} was not redirected from the restricted dashboard`);

        assert.equal(
            await isDisplayed(dashboardLabel(oppositeRole)),
            false,
            `${role} accessed the restricted dashboard`
        );

        const redirectedPath = new URL(
            await driver.getCurrentUrl()
        ).pathname;

        if (redirectedPath === account.dashboard) {

            await visible(dashboardLabel(role));

        } else {

            await visible(By.id("institutionalId"));
        }

        console.log(
            `${role} access to ${oppositeRole} dashboard restricted`
        );

        console.log(
            `Redirected to: ${redirectedPath}`
        );

        await driver.sleep(1500);
    }

    // Helper: Verify unauthenticated access.

    async function verifyUnauthenticatedAccess() {

        await launchBrowser();

        const protectedRoutes = [

            "/student-dashboard",

            "/faculty-dashboard",

            "/find-rides"
        ];

        for (const route of protectedRoutes) {

            await driver.get(`${BASE_URL}${route}`);

            await driver.wait(
                until.urlIs(`${BASE_URL}/login`),
                20000
            );

            await visible(By.id("institutionalId"));

            await visible(By.id("password"));

            console.log(
                `Unauthenticated access to ${route} restricted`
            );

            await driver.sleep(1000);
        }
    }

    // Close the browser after testing.

    afterEach(async function () {

        await closeBrowser();
    });

    // ==========================================
    // TC-11: Community-Based Access Control
    // ==========================================

    it("TC-11: Should restrict community dashboard access and separate available ride listings",
        async function () {

        // PART 1: STUDENT COMMUNITY

        console.log("\n--- STUDENT COMMUNITY ---");

        await launchBrowser();

        await login("Student");

        await verifyDashboard("Student");

        const studentRides = await getAvailableRideIds(
            "Student"
        );

        await verifyFindRides("Student");

        await verifyOppositeDashboardRestriction(
            "Student"
        );

        // PART 2: FACULTY COMMUNITY

        console.log("\n--- FACULTY COMMUNITY ---");

        await launchBrowser();

        await login("Faculty");

        await verifyDashboard("Faculty");

        const facultyRides = await getAvailableRideIds(
            "Faculty"
        );

        await verifyFindRides("Faculty");

        await verifyOppositeDashboardRestriction(
            "Faculty"
        );

        // PART 3: UNAUTHENTICATED ACCESS

        console.log("\n--- UNAUTHENTICATED ACCESS ---");

        await verifyUnauthenticatedAccess();

        // PART 4: COMMUNITY RIDE COMPARISON

        console.log("\n--- COMMUNITY RIDE COMPARISON ---");

        console.log(
            "Student available rides:",
            studentRides.length
        );

        console.log(
            "Faculty available rides:",
            facultyRides.length
        );

        const commonRides = studentRides.filter(
            id => facultyRides.includes(id)
        );

        assert.equal(
            commonRides.length,
            0,
            "The same available ride appears in both communities"
        );

        // Empty listings cannot demonstrate ride separation.

        if (
            studentRides.length === 0 ||
            facultyRides.length === 0
        ) {

            console.log(
                "BLOCKED: Available rides are required in both communities."
            );

            console.log(
                "Dashboard access checks passed, but ride separation requires additional test data."
            );

            this.skip();
        }

        console.log(
            "Common ride IDs across communities: 0"
        );

        console.log(
            "Displayed Student and Faculty ride listings do not overlap"
        );

        console.log(
            "Community UI access checks completed successfully"
        );

        await driver.sleep(1500);
    });
});