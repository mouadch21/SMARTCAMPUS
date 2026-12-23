pipeline {
    agent any

    tools {
        maven 'Maven'
        nodejs 'NodeJS'
    }

    options {
        skipDefaultCheckout(true)
        disableConcurrentBuilds()
        timestamps()
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm

                script {
                    env.IMAGE_TAG = sh(
                        script: 'git rev-parse --short=12 HEAD',
                        returnStdout: true
                    ).trim()
                }

                echo "Version du commit : ${env.IMAGE_TAG}"
            }
        }

        stage('Verification des outils') {
            steps {
                sh 'java -version'
                sh 'mvn -version'
                sh 'node --version'
                sh 'npm --version'
                sh 'docker version'
            }
        }

        stage('Backend - Build') {
            steps {
                sh 'mvn -B clean compile'
            }
        }

        stage('Backend - Tests') {
            steps {
                sh 'mvn -B test'
            }

            post {
                always {
                    junit 'target/surefire-reports/*.xml'
                }
            }
        }

        stage('Backend - Package') {
            steps {
                sh 'mvn -B package -DskipTests'

                archiveArtifacts(
                    artifacts: 'target/*.jar',
                    fingerprint: true
                )
            }
        }

        stage('Frontend - Installation') {
            steps {
                dir('frontend') {
                    sh 'npm ci'
                }
            }
        }

        stage('Frontend - Tests') {
            steps {
                dir('frontend') {
                    sh 'npm run test'
                }
            }
        }

        stage('Frontend - Build') {
            steps {
                dir('frontend') {
                    sh 'npm run build'

                    archiveArtifacts(
                        artifacts: 'dist/**',
                        fingerprint: true
                    )
                }
            }
        }

        stage('Docker - Backend') {
            steps {
                sh 'docker build -t smartcampus-api:$IMAGE_TAG .'
            }
        }

        stage('Docker - Frontend') {
            steps {
                sh 'docker build -t smartcampus-frontend:$IMAGE_TAG ./frontend'
            }
        }

        stage('Verification des images') {
            steps {
                sh 'docker image inspect smartcampus-api:$IMAGE_TAG --format "{{.Id}}"'
                sh 'docker image inspect smartcampus-frontend:$IMAGE_TAG --format "{{.Id}}"'
            }
        }
    }

    post {
        success {
            echo "Pipeline reussi - Version ${env.IMAGE_TAG}"
        }

        failure {
            echo 'Echec du pipeline applicatif'
        }
    }
}