package campuspulse.server;

import java.util.logging.Logger;

/**
 * Entry point for the CampusPulse WEB application (Phase 6A).
 *
 * Usage:
 *   java -cp out campuspulse.server.WebMain [port]
 * (port defaults to 8080; the server binds to 127.0.0.1 only)
 *
 * The console app entry point campuspulse.CampusPulseApp and all
 * backend test entry points are unchanged and still work.
 */
public class WebMain {

    private static final Logger LOGGER = Logger.getLogger(WebMain.class.getName());

    public static void main(String[] args) {
        int port = CampusPulseServer.DEFAULT_PORT;
        if (args.length > 0) {
            try {
                port = Integer.parseInt(args[0].trim());
            } catch (NumberFormatException e) {
                System.out.println("Ignoring invalid port '" + args[0]
                        + "', using default " + port);
            }
        }

        CampusPulseServer server = new CampusPulseServer("data", "frontend");
        try {
            server.start(port);
        } catch (Exception e) {
            // clear, actionable startup error; no stack trace to the user
            System.out.println("ERROR: could not start the CampusPulse web server: "
                    + e.getMessage());
            LOGGER.fine("Startup failure detail: " + e);
            System.exit(1);
        }

        // keep the process alive; shutdown hook stops the server cleanly
        Runtime.getRuntime().addShutdownHook(new Thread(() -> server.stop()));
        try {
            Thread.currentThread().join();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
