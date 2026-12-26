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

                stage('Docker Push') {
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'dockerhub-credentials',
                        usernameVariable: 'DOCKER_USER',
                        passwordVariable: 'DOCKER_TOKEN'
                    )
                ]) {
                    sh '''
                        set +x
                        set -eu

                        DOCKER_CONFIG=$(mktemp -d)
                        export DOCKER_CONFIG
                        trap 'rm -rf "$DOCKER_CONFIG"' EXIT

                        echo "Connexion a Docker Hub"

                        printf '%s' "$DOCKER_TOKEN" | docker login -u "$DOCKER_USER" --password-stdin

                        echo "Tag des images Docker"

                        docker tag smartcampus-api:$IMAGE_TAG moutchow/smartcampus:api-$IMAGE_TAG

                        docker tag smartcampus-frontend:$IMAGE_TAG moutchow/smartcampus:frontend-$IMAGE_TAG

                        echo "Publication du Backend"

                        docker push moutchow/smartcampus:api-$IMAGE_TAG

                        echo "Publication du Frontend"

                        docker push moutchow/smartcampus:frontend-$IMAGE_TAG

                        echo "Publication terminee"
                    '''
                }
            }
        }

        stage('Deploy Kubernetes') {
            steps {
                withCredentials([
                    file(
                        credentialsId: 'smartcampus-kubeconfig',
                        variable: 'KUBECONFIG'
                    )
                ]) {
                    sh '''
                        set +x
                        set -eu

                        echo "Verification de Kubernetes"

                        kubectl config current-context
                        kubectl auth whoami

                        echo "Verification des deux deploiements"

                        kubectl -n default set image deployment/smartcampus smartcampus=moutchow/smartcampus:api-${IMAGE_TAG} --dry-run=server

                        kubectl -n default set image deployment/smartcampus-frontend smartcampus-frontend=moutchow/smartcampus:frontend-${IMAGE_TAG} --dry-run=server

                        echo "Deploiement du Backend"

                        kubectl -n default set image deployment/smartcampus smartcampus=moutchow/smartcampus:api-${IMAGE_TAG}

                        kubectl -n default rollout status deployment/smartcampus --timeout=300s

                        echo "Backend deploye avec succes"

                        echo "Deploiement du Frontend"

                        kubectl -n default set image deployment/smartcampus-frontend smartcampus-frontend=moutchow/smartcampus:frontend-${IMAGE_TAG}

                        kubectl -n default rollout status deployment/smartcampus-frontend --timeout=300s

                        echo "Frontend deploye avec succes"

                        echo "Verification finale"

                        kubectl -n default get deployment smartcampus -o wide

                        kubectl -n default get deployment smartcampus-frontend -o wide

                        echo "Version deployee : ${IMAGE_TAG}"
                    '''
                }
            }
        }

        stage('Configurer les proxies SmartCampus') {
            steps {
                build job: 'smartcampus-pipeline', wait: true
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