import os
from flask import Flask, jsonify, send_from_directory
from flask_cors import CORS

from config import Config
from models import db
from routes.admin import admin_bp
from routes.ai import ai_bp
from routes.complaints import complaints_bp


def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    os.makedirs(app.config["UPLOAD_FOLDER"], exist_ok=True)
    CORS(app, resources={r"/api/*": {"origins": "*"}, r"/uploads/*": {"origins": "*"}})
    db.init_app(app)

    app.register_blueprint(complaints_bp)
    app.register_blueprint(ai_bp)
    app.register_blueprint(admin_bp)

    @app.route("/api/health", methods=["GET"])
    def health():
        db_uri = app.config.get("SQLALCHEMY_DATABASE_URI", "")
        supabase_configured = bool(
            app.config.get("SUPABASE_URL") and app.config.get("SUPABASE_KEY")
        )
        return jsonify(
            {
                "status": "ok",
                "service": "nagrik-map-api",
                "database_mode": "postgres" if "postgresql" in db_uri else "sqlite",
                "storage_mode": "supabase" if supabase_configured else "local",
                "yolo_enabled": app.config["ENABLE_YOLO"],
                "camera_module_enabled": app.config["ENABLE_CAMERA_MODULE"],
                "gemini_configured": bool(app.config["GEMINI_API_KEY"]),
            }
        )

    @app.route("/uploads/<path:filename>", methods=["GET"])
    def serve_upload(filename):
        return send_from_directory(app.config["UPLOAD_FOLDER"], filename)

    @app.errorhandler(413)
    def file_too_large(_err):
        return jsonify({"error": "Uploaded image exceeds 10 MB limit"}), 413

    with app.app_context():
        db.create_all()

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=True)
